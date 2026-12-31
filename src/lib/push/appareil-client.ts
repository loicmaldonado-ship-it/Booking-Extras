// Notifications sur cet appareil, côté navigateur : ce qu'il sait faire, et son abonnement.

export type Capacite = "ok" | "a_installer" | "bloquees" | "impossible" | "pas_reglees";

// iPhone et iPad : Apple n'autorise les notifications que pour un site ajouté à l'écran d'accueil, et ouvert de là.
// (Un iPad se présente comme un Mac : on le reconnaît à son écran tactile.)
export function estIphone(nav: { userAgent: string; platform?: string; maxTouchPoints?: number }): boolean {
  return /iPhone|iPad|iPod/.test(nav.userAgent) || (nav.platform === "MacIntel" && (nav.maxTouchPoints ?? 0) > 1);
}

function installee(): boolean {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
}

export function capacite(): Capacite {
  if (estIphone(navigator) && !installee()) return "a_installer";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "impossible";
  if (!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY) return "pas_reglees";
  return Notification.permission === "denied" ? "bloquees" : "ok";
}

// `ready` n'arrive jamais si le site n'a pas pu installer son service : on n'attend pas plus de 8 secondes.
async function service(): Promise<ServiceWorkerRegistration> {
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, refuser) => setTimeout(() => refuser(new Error("service absent")), 8_000)),
  ]);
}

export async function abonnementActuel(): Promise<string | null> {
  return (await (await service()).pushManager.getSubscription())?.endpoint ?? null;
}

function cleEnOctets(cle: string) {
  const base64 = (cle + "=".repeat((4 - (cle.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from([...window.atob(base64)].map((c) => c.charCodeAt(0)));
}

// L'abonnement du navigateur est commun à tout le site (espace candidat compris) : on le réutilise, et on ne le résilie
// jamais d'ici — désactiver retire l'appareil de la liste de l'équipe, sans couper l'autre.
export async function abonner(): Promise<{ endpoint: string; p256dh: string; auth: string } | null> {
  const push = (await service()).pushManager;
  const abonnement =
    (await push.getSubscription()) ??
    (await push.subscribe({ userVisibleOnly: true, applicationServerKey: cleEnOctets(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!) }));
  const { endpoint, keys } = abonnement.toJSON();
  return endpoint && keys?.p256dh && keys?.auth ? { endpoint, p256dh: keys.p256dh, auth: keys.auth } : null;
}

export async function montrerIci(envoi: { title: string; body: string; url: string }) {
  await (await service()).showNotification(envoi.title, { body: envoi.body, icon: "/logo/appli-192.png", badge: "/logo/appli-192.png", data: { url: envoi.url } });
}
