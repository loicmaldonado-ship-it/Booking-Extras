import Link from "@/components/ui/lien";
import type { ReactNode } from "react";
import {
  BookOpen as HelpIcon,
  Plus,
  Clapperboard,
  Users,
  Megaphone,
  FileText,
  Video,
  BookOpen,
  Shirt,
  FolderOpen,
  Share2,
  MessageCircle,
  UsersRound,
  Settings,
  type LucideIcon,
} from "lucide-react";
import { Card, Badge } from "@/components/ui/card";

// Guide de prise en main, réécrit dans l'appli (voir aussi la version
// artefact publiée pour Loïc). Chaque chapitre correspond à une section
// réelle du produit — en ajouter un ou une étape ici est la façon
// "automatique" de garder ce guide à jour : à chaque nouvelle fonctionnalité
// livrée, on met à jour le chapitre concerné dans la même session.
const AUDIENCE = {
  tous: { label: "Tout le monde", tone: "default" as const },
  chef: { label: "Chef·fe", tone: "coral" as const },
  assistant: { label: "Assistant·e", tone: "turquoise" as const },
};

function GuideChapter({
  id,
  icon: Icon,
  title,
  audiences,
  intro,
  children,
}: {
  id: string;
  icon: LucideIcon;
  title: string;
  audiences: (keyof typeof AUDIENCE)[];
  intro: string;
  children: ReactNode;
}) {
  return (
    <Card id={id} className="scroll-mt-20 flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ink-raised-2 text-coral">
          <Icon size={19} strokeWidth={1.75} />
        </div>
        <div>
          <h2 className="text-xl font-semibold">{title}</h2>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {audiences.map((a) => (
              <Badge key={a} tone={AUDIENCE[a].tone}>
                {AUDIENCE[a].label}
              </Badge>
            ))}
          </div>
        </div>
      </div>
      <p className="text-sm text-text-muted">{intro}</p>
      {children}
    </Card>
  );
}

function Steps({ items }: { items: ReactNode[] }) {
  return (
    <ol className="flex flex-col gap-2.5">
      {items.map((item, i) => (
        <li key={i} className="flex gap-3 text-sm text-text-muted">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ink-raised-2 text-xs font-medium text-text">
            {i + 1}
          </span>
          <span className="pt-0.5">{item}</span>
        </li>
      ))}
    </ol>
  );
}

function Callout({ tone = "turquoise", children }: { tone?: "turquoise" | "yellow"; children: ReactNode }) {
  const styles =
    tone === "yellow" ? "border-yellow/50 bg-yellow/10 text-yellow" : "border-turquoise/50 bg-turquoise/10 text-turquoise";
  return (
    <div className={`rounded-xl border px-4 py-3 text-sm ${styles}`}>
      <span className="text-text-muted">{children}</span>
    </div>
  );
}

function MiniGrid({ items }: { items: { title: string; body: ReactNode }[] }) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {items.map((it) => (
        <div key={it.title} className="rounded-xl border border-border bg-ink px-4 py-3">
          <p className="text-sm font-semibold">{it.title}</p>
          <p className="mt-1 text-sm text-text-muted">{it.body}</p>
        </div>
      ))}
    </div>
  );
}

function UI({ children }: { children: ReactNode }) {
  return <code className="rounded border border-border bg-ink-raised-2 px-1.5 py-0.5 text-[0.85em]">{children}</code>;
}

const NAV = [
  { id: "premiers-pas", label: "Premiers pas" },
  { id: "projets", label: "Projets" },
  { id: "base-profils", label: "Base Profils" },
  { id: "annonces", label: "Annonces" },
  { id: "candidatures", label: "Candidatures" },
  { id: "casting", label: "Casting" },
  { id: "bookings", label: "Bookings" },
  { id: "essayages", label: "Essayages" },
  { id: "documents", label: "Documents" },
  { id: "tenues", label: "Tenues" },
  { id: "partage", label: "Partage" },
  { id: "mineurs", label: "Mineurs / DRIEETS" },
  { id: "messagerie", label: "Messagerie" },
  { id: "equipe", label: "Équipe & boîte mail" },
  { id: "autres", label: "Modèles, Barème, RGPD" },
];

// Titre de l'onglet du navigateur (30/12/2026).
export const metadata = { title: "Guide" };

export default function AidePage() {
  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="flex items-center gap-2 text-3xl font-semibold">
          <HelpIcon size={28} strokeWidth={1.75} />
          Prise en main
        </h1>
        <p className="mt-2 max-w-2xl text-text-muted">
          Ce guide suit l&apos;ordre dans lequel tu utiliseras vraiment l&apos;outil, du premier
          login jusqu&apos;au trombinoscope envoyé au réal. Chaque section se lit seule — pas
          besoin de tout lire d&apos;un coup.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {NAV.map((n) => (
          <a
            key={n.id}
            href={`#${n.id}`}
            className="rounded-full border border-border-strong px-3 py-1.5 text-xs font-medium text-text transition-colors hover:border-coral/60 hover:text-text"
          >
            {n.label}
          </a>
        ))}
      </div>

      <GuideChapter
        id="premiers-pas"
        icon={Plus}
        title="Premiers pas"
        audiences={["tous"]}
        intro="Une fois ton compte créé (invitation reçue par email), voici ce que tu trouves en arrivant et comment naviguer."
      >
        <div>
          <p className="mb-2 text-sm font-semibold">Le tableau de bord (page d&apos;accueil)</p>
          <Steps
            items={[
              <>
                <strong className="text-text">Projets en cours</strong> en haut — les mêmes cartes que la page
                Projets (image, « En tournage » ou « Tournage dans N jours », annonces en ligne, rôles au casting,
                journées à venir) avec leurs accès directs <UI>📣 Annonces</UI>, <UI>🎭 Casting</UI>,{" "}
                <UI>🎬 Bookings</UI>. Quatre projets au plus, en cartes plus petites : ceux en tournage d&apos;abord ; <UI>Tous les projets →</UI>{" "}
                pour le reste.
              </>,
              <>
                <strong className="text-text">Notifications</strong> à gauche — les mêmes que la cloche : nouvelles
                candidatures, réponses, comptes créés, envois de casting. Les non lues sont en gras avec la pastille{" "}
                <UI>Nouveau</UI> ; un clic ouvre la page concernée. <UI>Tout marquer comme lu</UI> les vide d&apos;un
                coup pour toute l&apos;équipe.
              </>,
              <>
                <strong className="text-text">À droite</strong> — les annonces ouvertes avec l&apos;image de leur
                projet (un clic ouvre leurs candidatures, avec le nombre à trier), puis les prochains tournages, la
                date en gros (confirmé·es et convocations restant à envoyer).
              </>,
            ]}
          />
        </div>
        <div>
          <p className="mb-2 text-sm font-semibold">Le bandeau du haut</p>
          <Steps
            items={[
              <>
                <strong className="text-text">Barre de sections</strong> (sous le bandeau, sur toutes les pages) — les
                sections du quotidien dans une bande de couleur : Tableau de bord, Base Profils, Casting, Annonces &amp; candidatures,
                Bookings, Essayages, Projets, Partage. Un seul clic pour passer de l&apos;une à l&apos;autre ; la section où tu es
                est dans un bloc blanc, et son nom est souligné.
              </>,
              <>
                <strong className="text-text">Menus</strong> (en haut, à côté du logo, ou la touche <UI>M</UI> du clavier) —
                ouvre une fenêtre avec <strong className="text-text">les sections qui ne sont pas dans la barre</strong>, en
                grandes tuiles (Modèles, Barème, Mineurs, Équipe…). Clique une tuile, ou tape la touche écrite dessus :{" "}
                <UI>M</UI> puis <UI>1</UI> t&apos;emmène dans Modèles sans la souris. <UI>Échap</UI> ferme la fenêtre.
                Sur téléphone, la barre défile du doigt et le bouton <UI>Menus</UI> reste en haut.
              </>,
              <>
                <strong className="text-text">L&apos;onglet du navigateur dit où tu es</strong> — « Bookings · HG ·
                19/12 », « Casting · HG », le nom du profil sur une fiche : pratique quand plusieurs onglets sont ouverts.
                Quand des notifications <strong className="text-text">« À faire »</strong> ne sont pas lues, leur nombre
                passe devant, entre parenthèses (« (3) Casting · HG ») — visible même depuis une autre fenêtre. Sur les
                longues listes, <UI>↑ Haut de page</UI> apparaît en bas à gauche dès que tu as beaucoup défilé.
              </>,
              <>
                <strong className="text-text">Le site t&apos;aide à trouver où cliquer.</strong> Un bouton pâle attend
                encore quelque chose : si tu cliques dessus, la page va jusqu&apos;au champ oublié, l&apos;encadre et
                écrit <UI>Il manque ça</UI> ; il s&apos;allume quand tout est prêt. Et quand tu reviens sur une liste
                après avoir ouvert une fiche, la carte que tu avais ouverte est encadrée un instant.
              </>,
              <>
                La barre et la fenêtre te ramènent à la{" "}
                <strong className="text-text">dernière page ouverte dans la section</strong> (ex. Casting ›
                Silhouettes, avec l&apos;onglet, les rôles ouverts, la recherche et les filtres), même après un détour
                par une autre section. Un clic sur la section où tu es déjà te ramène à son accueil, pour
                repartir de zéro. La mémoire dure 12 heures. Deux exceptions :{" "}
                <strong className="text-text">Base Profils</strong> rouvre toujours sur son accueil, et dans Casting tu
                retrouves le rôle ouvert, mais pas le profil sur lequel tu étais arrivé·e.
              </>,
              <>
                Dans le Casting, taper un nom dans la recherche affiche les profils trouvés : <UI>→ Prénom NOM · rôle</UI>
                ouvre le rôle et descend jusqu&apos;à sa carte. Une notification « a envoyé sa vidéo » mène, elle aussi,
                directement à la carte de la personne.
              </>,
              <>
                <strong className="text-text">Passage rapide d&apos;une section à l&apos;autre</strong> — une section que
                tu viens de voir se réaffiche tout de suite quand tu y reviens dans les 30 secondes, et celle dont tu
                vises l&apos;onglet commence à se charger avant ton clic. Au clic, l&apos;onglet choisi s&apos;allume
                tout de suite ; si la page met un instant à venir, un trait de chargement passe tout en haut de
                l&apos;écran pendant que la page en cours reste affichée. Ce que tu enregistres toi-même apparaît
                toujours aussitôt. Ce qu&apos;une autre personne de l&apos;équipe vient de changer peut mettre jusqu&apos;à
                30 secondes à apparaître quand tu reviens sur une section : recharge la page pour l&apos;avoir tout de suite.
              </>,
              <>
                <strong className="text-text">Fenêtre d&apos;équipe</strong> — le bouton <UI>💬 Équipe</UI>, en bas à
                droite de toutes les pages, ouvre une petite fenêtre avec deux onglets. <UI>💬 Discussion</UI> : le chat
                interne. Choisis le <UI>Fil</UI> en haut — <strong className="text-text">Général</strong> pour toute
                l&apos;équipe, ou le fil d&apos;un projet (vu par toutes les personnes qui ont accès au projet). Chaque
                message montre la photo de profil de la personne à côté de son nom (ses initiales si elle n&apos;a pas
                de photo). <UI>Entrée</UI> envoie, <UI>Maj</UI> + <UI>Entrée</UI> va à la ligne ; ton message
                s&apos;affiche tout de suite. Quand un·e collègue est en train d&apos;écrire dans le fil, une bulle le
                dit en bas (« … écrit »). Sur le bord de chaque bulle, <UI>🙂＋</UI> ouvre six réactions (👍 ❤️ 😂 😮 🙏 ✅) : la
                pastille, posée sur la bulle, affiche l&apos;emoji et le nombre, les noms apparaissent au survol, et un
                clic sur ta propre réaction la retire. Sous ton dernier message, une ligne dit qui a ouvert la
                discussion depuis : « ✓ Vu par … », ou « Envoyé · pas encore vu ». Sous la zone de saisie, <UI>🎤 Vocal</UI> enregistre un message vocal (ton
                navigateur demande le micro la première fois ; 2 minutes au plus) : <UI>■ Arrêter et envoyer</UI> le
                fait partir, <UI>✕ Annuler</UI> le jette. <UI>🖼️ Image ou GIF</UI> joint une image de ton ordinateur ou
                de ton téléphone (10 Mo au plus) ; tu peux aussi coller une image copiée directement dans la zone de
                saisie. Vocaux et images ne sont lisibles que par les personnes qui voient le fil. La fenêtre repliée{" "}
                <strong className="text-text">se déplie toute seule</strong> quand quelqu&apos;un t&apos;écrit ou te
                confie une demande ; le bouton écrit le nombre de messages non lus et de rappels pour toi.{" "}
                <UI>▾ Replier</UI> la range. Le second onglet, <UI>✅ Rappels</UI>, est décrit juste après.
              </>,
              <>
                <strong className="text-text">Activité du projet</strong> — dans le bandeau du titre des pages{" "}
                <strong className="text-text">Casting</strong>, <strong className="text-text">Bookings</strong> et
                d&apos;une journée de tournage, le bouton <UI>🕘 Activité</UI> ouvre une fenêtre volante, étroite, à droite de
                l&apos;écran (au-dessus du bouton <UI>💬 Équipe</UI> ; si tu ouvres la fenêtre d&apos;équipe, elle se pousse à côté),
                avec ce qui s&apos;est passé sur le projet depuis 30 jours, pour la section où tu es et elle seule. Elle
                ne bloque pas la page : tu continues à travailler, elle se met à jour toute seule, et ce qui arrive
                entre par le haut avec la mention « Nouveau ». Elle reste ouverte d&apos;une journée ou d&apos;une page à
                l&apos;autre, jusqu&apos;à <UI>▾ Replier</UI> (ou un nouveau clic sur le bouton). Dans Bookings : les
                convocations et messages envoyés par l&apos;équipe (qui, quoi, à combien de personnes), les candidatures
                et les réponses reçues. Dans le Casting : les messages de casting envoyés, qui a envoyé sa self-tape,
                les propositions reçues. <UI>Voir →</UI> mène droit à la personne quand c&apos;est possible. Le bouton écrit « nouveau » quand
                il s&apos;est passé quelque chose depuis ta dernière visite.
              </>,
              <>
                <strong className="text-text">Rappels</strong> — second onglet de la fenêtre d&apos;équipe,{" "}
                <UI>✅ Rappels</UI> : les demandes à faire, comme une liste de rappels partagée. Place-toi sur la page
                concernée, clique <UI>＋ Nouvelle demande</UI>, écris ce qu&apos;il faut faire, choisis{" "}
                <UI>Pour</UI> (une personne du fil, ou toute l&apos;équipe) et, si tu veux, une date dans{" "}
                <UI>Pour le</UI>. Chaque demande montre la photo de la personne à qui elle est confiée et de celle qui
                la demande. Elle garde un bouton <UI>📍 … →</UI> qui ramène à la page d&apos;où elle a été
                écrite (décoche « Garder un bouton vers cette page » pour t&apos;en passer). Le rond à gauche la coche
                comme faite — le nom de la personne qui l&apos;a cochée est gardé, et un nouveau clic la rouvre. En haut :{" "}
                <UI>Pour moi</UI> (tout ce qui t&apos;est confié, tous projets confondus), <UI>Cette page</UI>,{" "}
                <UI>Ce fil</UI> et <UI>Faits</UI> (30 derniers jours). Un retard est écrit « ⚠️ en retard ». Quand
                quelqu&apos;un te confie une demande, la fenêtre se déplie sur tes rappels, et le bouton replié écrit
                « 2 rappels pour toi ». <UI>Supprimer</UI> est réservé à la personne qui a écrit la demande et à celle à
                qui elle est confiée.
              </>,
              <>
                <strong className="text-text">Recherche rapide</strong> — au clavier, <UI>⌘K</UI> (ou{" "}
                <UI>Ctrl</UI> + <UI>K</UI> sur PC) ouvre une fenêtre pour retrouver un profil, un projet ou une
                annonce par nom. Il n&apos;y a plus de bouton dans le bandeau.
              </>,
              <>
                <strong className="text-text">Cloche</strong> — notifications de ton équipe, rangées en deux parties :{" "}
                <strong className="text-text">À faire</strong> (envois de casting, retours de la MES, commentaires sur
                les liens partagés, réponses) puis <strong className="text-text">Pour info</strong> (candidatures,
                comptes créés), et dans chacune un bloc par projet. Une seule ligne par annonce ou par sorte : « 2
                nouvelles » ou « Nouveau » dit ce qui n&apos;est pas lu, la ligne d&apos;une annonce donne aussi le nombre de
                candidatures <UI>à trier</UI>, et chaque ligne dit le jour (« aujourd&apos;hui 14h02 », « hier », « sam.
                5/12 »). Dans <strong className="text-text">À faire</strong>, les 3 dernières notifications d&apos;une
                ligne sont écrites directement dessous, en entier (« Romain : « Peut-être » pour Tess MALICZAK ») ;{" "}
                <UI>Voir les 2 autres</UI> montre la suite. Dans <strong className="text-text">Pour info</strong>,{" "}
                <UI>Voir les 37</UI> déplie le détail. Une ligne de liens partagés dit ce qu&apos;elle contient («&nbsp;4
                avis du réal et 1 commentaire&nbsp;»), et un avis ou un commentaire du réal ouvre le Casting sur la carte
                du profil. Sous chaque ligne : <UI>✓ Lu</UI> (la ligne reste,
                sans « Nouveau ») et <UI>✓✓ Traité</UI> (la ligne s&apos;enlève du panneau et du tableau de bord). La
                ligne d&apos;une annonce qui a encore des candidatures à trier n&apos;a pas de <UI>Traité</UI> : elle
                s&apos;enlève toute seule une fois le tri fait. Ce qui est déjà lu et plus vieux qu&apos;hier est rangé
                dans <UI>Plus ancien</UI>, en bas. Les filtres du haut donnent le nombre de nouvelles par sorte. Ce qui
                est lu ou traité l&apos;est pour toute l&apos;équipe du projet, jamais pour les autres cheffes.{" "}
                <UI>Tout marquer comme lu</UI> en haut du panneau.{" "}
                <strong className="text-text">Sons :</strong> deux notes claires quand une notification{" "}
                <strong className="text-text">À faire</strong> arrive ; trois petites notes plus graves pour un message
                ou un rappel de l&apos;équipe ; rien pour ce qui est <strong className="text-text">Pour info</strong>.
                En bas du panneau, <UI>🔔 Son activé</UI> coupe les deux (<UI>🔕 Son coupé</UI> les remet),{" "}
                <UI>▶ Notification</UI> et <UI>▶ Équipe</UI> les font entendre. Le réglage vaut pour l&apos;appareil
                sur lequel tu le fais. Les sons jouent aussi quand tu es sur un autre onglet ou dans une autre application,
                tant que le site reste ouvert sur l&apos;ordinateur (dans la minute qui suit) ; sur téléphone, seulement
                quand le site est à l&apos;écran. Jamais à l&apos;ouverture d&apos;une page pour ce qui était déjà là.
              </>,
              <>
                <strong className="text-text">Notifications sur le téléphone</strong> — en bas du panneau de la cloche,{" "}
                <UI>📱 Sur mon téléphone</UI>, à faire <strong className="text-text">depuis ton téléphone</strong>. Sur
                iPhone, installe d&apos;abord le site : dans Safari, <strong className="text-text">Partager</strong> →{" "}
                <strong className="text-text">Sur l&apos;écran d&apos;accueil</strong>, puis ouvre Booking Extras depuis
                l&apos;écran d&apos;accueil. Touche <UI>Activer sur cet appareil</UI>, réponds Autoriser, puis{" "}
                <UI>Envoyer un essai</UI>. Trois sortes, que tu gardes ou non :{" "}
                <strong className="text-text">À faire</strong>, <strong className="text-text">Réponses des profils</strong>{" "}
                (par mail, coupées au départ) et <strong className="text-text">Équipe</strong> : messages, rappels
                qu&apos;on te confie, et à 8 h ceux qui te sont confiés et dont c&apos;est l&apos;échéance. Les candidatures et les comptes créés ne
                sonnent jamais. Ça arrive en une à deux minutes, groupé quand plusieurs choses tombent en même temps ; ce
                que tu as déjà vu sur le site n&apos;est pas envoyé. Rien de 21 h à 8 h : tout est regroupé à 8 h.
                Aucun nom ni message n&apos;est écrit sur l&apos;écran verrouillé. En la touchant, tu arrives au bon
                endroit, après connexion si ta session s&apos;est fermée.
              </>,
              <>
                <strong className="text-text">Ta photo</strong> — en haut à droite, pour changer ton avatar et
                (sur mobile) te déconnecter. <UI>Mon profil</UI> dans ce menu ouvre ta fiche membre.
              </>,
              <>
                <strong className="text-text">1 heure sans activité.</strong> Par sécurité, tu es déconnecté·e
                après une heure sans rien faire sur le site (aucun clic, aucune frappe, aucun défilement) ; tant que
                tu travailles, ta session reste ouverte. 5 minutes avant, un bandeau te prévient : un clic n&apos;importe
                où (ou <UI>Je suis là</UI>) la garde ouverte. À l&apos;expiration, une fenêtre te demande seulement ton
                mot de passe : tu restes sur la page et rien de ce que tu as écrit n&apos;est perdu.
              </>,
              <>
                <strong className="text-text">Ton mot de passe.</strong> Un nouveau mot de passe fait au moins 12
                caractères : une petite phrase marche très bien. Tu le changes dans <UI>Mon profil</UI>. Après 6 essais
                ratés, la connexion se bloque 15 minutes ; <UI>Mot de passe oublié ?</UI> t&apos;envoie un lien pour
                entrer sans attendre.
              </>,
            ]}
          />
        </div>
        <Callout>
          <strong className="text-text">Un projet à la fois.</strong> Beaucoup de sections (Bookings, Casting,
          Essayages) travaillent sur « le projet actuel », affiché en haut de la page. Change de projet via{" "}
          <UI>Changer de projet</UI> en passant d&apos;un tournage à l&apos;autre.
        </Callout>
        <Callout tone="yellow">
          <strong className="text-text">Fiche membre obligatoire (chef·fes).</strong> Photo, nom, prénom et
          téléphone sont demandés à la première connexion sur <UI>Mon profil</UI> — impossible d&apos;utiliser le
          reste de l&apos;appli tant qu&apos;elle n&apos;est pas complète.
        </Callout>
      </GuideChapter>

      <GuideChapter
        id="projets"
        icon={Clapperboard}
        title="Projets"
        audiences={["chef"]}
        intro="Un projet, c'est un tournage — un film, une série, une pub. Tout part de là : annonces, casting, bookings et documents sont toujours rattachés à un projet précis."
      >
        <Steps
          items={[
            <>
              Va dans <strong className="text-text">Projets</strong> → <UI>+ Nouveau projet</UI>.
            </>,
            <>
              Renseigne le nom, les dates, le lieu, la société de production et le·la réalisateur·ice — ces
              infos réapparaissent sur tous les documents générés.
            </>,
            <>
              Ajoute une <strong className="text-text">signature</strong> (convocations) et, si besoin, une
              <strong className="text-text"> photo de projet</strong> qui servira de logo sur tes annonces.
            </>,
            <>
              Configure le <strong className="text-text">barème</strong> et la{" "}
              <strong className="text-text">convention</strong> pour que les majorations se calculent
              automatiquement.
            </>,
          ]}
        />
        <p>
          <strong className="text-text">La page Projets</strong> montre une carte par projet, rangée par moment du
          tournage : <UI>🎬 En tournage</UI>, <UI>⏳ En préparation</UI>, <UI>✔ Tournage terminé</UI>. Chaque carte donne
          les dates, le lieu, le nombre d&apos;annonces en ligne, de rôles au casting et de journées à venir, et emmène
          directement vers <UI>📣 Annonces</UI>, <UI>🎭 Casting</UI> ou <UI>🎬 Bookings</UI> de ce projet. La recherche et
          les boutons de type (Film, Série…) s&apos;appliquent tout de suite ; <UI>📦 Voir les archivés</UI> affiche aussi
          les projets archivés. Les annonces d&apos;un projet archivé disparaissent de la page Annonces.
        </p>
        <p>
          <strong className="text-text">Image du projet</strong> : sur la carte, <UI>📷 Ajouter une image</UI> (ou glisse
          une image dessus) ; elle se change et se retire aussi en tête de la fiche du projet. Elle n&apos;est vue que
          par l&apos;équipe. Sans image, la carte montre le logo des documents du projet, sinon la photo des annonces, sinon
          les initiales du projet.
        </p>
        <p>
          <strong className="text-text">La fiche d&apos;un projet</strong> s&apos;ouvre sur son image, son titre et ses
          dates, puis trois grands chiffres qui emmènent vers ses annonces, son casting et ses bookings. Les blocs{" "}
          <UI>Identité</UI>, <UI>Tournage</UI> et <UI>Contact projet</UI> ne montrent que ce qui est rempli ; ce qui
          manque est résumé dans <UI>À compléter</UI>, avec un bouton <UI>Compléter</UI>. Quand Bookings, Casting ou
          Essayages te demandent <UI>Sur quel projet veux-tu travailler ?</UI>, clique simplement la carte du projet.
        </p>
        <Callout tone="yellow">
          <strong className="text-text">Boîte Gmail du projet (optionnel).</strong> Tu peux donner à un projet
          sa propre adresse d&apos;envoi, différente de la tienne.
        </Callout>
      </GuideChapter>

      <GuideChapter
        id="base-profils"
        icon={Users}
        title="Base Profils"
        audiences={["tous"]}
        intro="Le carnet d'adresses partagé de toute l'équipe : chaque profil n'existe qu'une fois, quel que soit le nombre de projets sur lesquels la personne travaille."
      >
        <Steps
          items={[
            <>
              <strong className="text-text">Trouver un profil</strong> : cherche-le par son nom, prénom, email ou
              téléphone (3 lettres minimum), ou par critères (voir ci-dessous). Sous la recherche, le compteur
              indique combien de profils correspondent. Les résultats sont limités à 60 : précise ta recherche
              s&apos;il y en a davantage.
            </>,
            <>
              <strong className="text-text">Lire une fiche</strong> : en tête, le portrait en grand (un clic
              l&apos;agrandit), le nom, l&apos;âge, les quatre repères (taille, poids, yeux, cheveux), le téléphone,
              l&apos;email et les actions (<UI>+ Ajouter à un booking</UI>, <UI>🎬 Envoyer en casting</UI>,{" "}
              <UI>✎ Modifier</UI>…). Dessous, à gauche : photos, mensurations (ce qui manque est listé dans « À
              compléter »), langues et aptitudes, journées, messagerie. À droite : coordonnées, <UI>🚗 Véhicule</UI> (type,
              marque et photo du véhicule, à part des photos de la personne), espace personnel, disponibilités, liens,
              suivi interne. Si une fiche affiche <UI>🔒 Contact réservé</UI>, ses coordonnées ne sont pas
              affichées et le site ne lui envoie rien depuis ton compte : passe par la direction de casting.
            </>,
            <>
              <strong className="text-text">Prénom écrit deux fois</strong> (« Affoue AFFOUE KOUASSI ») : la
              personne a mis son nom complet dans le champ du nom. Ouvre <UI>✎ Modifier</UI> : sous{" "}
              <UI>Nom de famille</UI>, un encadré ⚠ le signale et le bouton <UI>Garder « Kouassi »</UI> corrige le
              champ ; puis <UI>Enregistrer</UI>. Le même encadré prévient la personne à l&apos;inscription, sans la
              bloquer.
            </>,
            <>
              <strong className="text-text">Chercher par critères</strong> : sous le champ du nom, clique le{" "}
              <UI>Genre</UI> (Femme, Homme…) : la recherche part tout de suite. Donne des fourchettes{" "}
              <UI>Âge de … à … ans</UI>, <UI>Taille de … à … cm</UI>, <UI>Poids de … à … kg</UI> (ex. Homme, 90 à
              100 kg), puis Entrée ou <UI>Rechercher</UI> ; un seul côté rempli veut dire « au moins » ou « au plus ».
              Les menus (<UI>Compte Myrole</UI>, <UI>Véhicule</UI>, langues, sports, aptitudes) s&apos;appliquent dès
              le choix. <UI>＋ Plus de critères</UI> ajoute code postal, pointure, tours de poitrine/taille/hanches,
              veste, pantalon… Un critère en cours passe en couleur pleine ; <UI>✕ Tout effacer</UI> les retire tous
              d&apos;un coup. Tous les profils de la base qui correspondent s&apos;affichent, avec leur taille et leur
              poids sur la carte ; un profil sans la mensuration demandée n&apos;apparaît pas.
            </>,
            <>
              <strong className="text-text">Chercher par langue, sport ou aptitude</strong> : les menus{" "}
              <UI>Toutes les langues</UI>, <UI>Tous les sports</UI> et <UI>Toutes les aptitudes</UI> listent ce qui
              est déjà renseigné dans la base, avec le nombre de profils (ex. <UI>Wolof (3)</UI>). Les profils trouvés
              affichent leurs langues, sports et aptitudes sous leur nom. Chaque personne les remplit dans son espace
              ou en postulant (facultatif) ; l&apos;équipe peut les compléter dans <UI>Modifier</UI>, carte{" "}
              <UI>Langues, sports et aptitudes</UI> (une suggestion en un clic, ou tape la tienne puis{" "}
              <UI>Ajouter</UI>).
            </>,
            <>
              <strong className="text-text">Garder une recherche</strong> : quand des critères sont posés, le bouton{" "}
              <UI>⭐ Garder cette recherche</UI> apparaît sous le panneau. Donne-lui un nom (« Hommes 40-60 Paris ») :
              elle rejoint la rangée <UI>⭐ Mes recherches</UI>, et un clic dessus relance exactement les mêmes critères
              — avec les profils d&apos;aujourd&apos;hui, pas ceux du jour où tu l&apos;as gardée. Celle qui est à
              l&apos;écran est marquée « ✓ ». Le <UI>×</UI> à droite du nom la supprime (après confirmation ; aucun
              profil n&apos;est touché). Tes recherches sont à toi : tu les retrouves sur ton téléphone comme sur ton
              ordinateur, et tes collègues ont les leurs. 30 au maximum.
            </>,
            <>
              <strong className="text-text">Listes de l&apos;équipe</strong> : pour retrouver d&apos;un clic tes
              habitués, les profils « bons en époque » ou ceux à rappeler. Dans le trombinoscope, coche des profils puis{" "}
              <UI>⭐ Ranger dans une liste</UI> : choisis une liste existante, ou tape le nom d&apos;une nouvelle. Sur une
              fiche, le bloc <UI>⭐ Listes de l&apos;équipe</UI> montre toutes les listes en pastilles — « ✓ » quand le
              profil y est rangé, un clic le range ou le sort. Sous le panneau de recherche, la rangée{" "}
              <UI>⭐ Listes de l&apos;équipe</UI> ouvre une liste (avec son nombre de profils) ; tu peux encore y
              chercher par critères. Liste ouverte : son nom se change dans le champ, <UI>Retirer de « … »</UI> en sort
              les profils cochés (leurs fiches ne bougent pas), et <UI>🗑 Supprimer la liste</UI> la retire pour toute
              l&apos;équipe, après confirmation. Un profil peut être dans plusieurs listes ; les listes sont partagées
              avec ton équipe, pas avec les autres. 50 au maximum.
            </>,
            <>
              <UI>+ Nouveau profil</UI>, ou laisse-le·la candidater directement via une annonce : dès
              qu&apos;une personne a créé son compte, elle apparaît dans la Base Profils (avec son âge, calculé
              d&apos;après sa date de naissance, sous son nom). Identité,
              contact, genre et pronom, adresse complète (rue, code postal, ville), commune de naissance et
              une photo portrait sont obligatoires — le reste (mensurations, véhicule) peut attendre. Coche{" "}
              <UI>Comédien·ne</UI> pour créer un profil minimal (juste le nom) et faire apparaître sa{" "}
              <strong className="text-text">tranche d&apos;âge</strong> et les coordonnées de son{" "}
              <strong className="text-text">agent</strong> (nom, agence, email, téléphone), rattachées à la fiche.
              Juste après la création (et tant que la personne n&apos;a pas de compte), la fiche propose{" "}
              <UI>✉️ Inviter à créer son compte</UI> : elle reçoit par email le lien <UI>Crée ton compte</UI> (valable
              30 jours) et complète elle-même ses mensurations, photos et disponibilités. Le bouton est aussi dans la
              carte <UI>🔑 Espace personnel</UI> de la fiche.
            </>,
            <>
              Sous le nom, la ligne <strong className="text-text">🕓 Fiche mise à jour le…</strong> donne la date de la
              dernière modification de la fiche (par la personne ou par l&apos;équipe) : tu sais si les infos datent de
              la semaine dernière ou d&apos;il y a deux ans. En haut de chaque fiche, <UI>🗂️ Parcours</UI> dit d&apos;un coup d&apos;œil ce que la personne a fait chez
              nous : nombre de projets, journées tournées, la dernière, celles à venir, castings, annulations.
              Dessous, une carte par projet (fonctions, journées, casting) ; <UI>Voir le fil</UI> déplie le détail
              daté — a postulé, ajouté·e au casting, selftape reçue, booké·e, convocation, réponse, a tourné. Le nom
              de la personne de l&apos;équipe est écrit à côté du geste quand le site le connaît (messages envoyés,
              ajouts au casting). Tu n&apos;y vois que tes projets.
            </>,
            <>
              Complète les <strong className="text-text">mensurations</strong> et ajoute ses{" "}
              <strong className="text-text">photos</strong> — portrait, pied, selfie, et si besoin des photos
              en tenue.
            </>,
            <>
              <strong className="text-text">Photos à rafraîchir</strong> : si la dernière photo a été ajoutée il y a
              plus d&apos;un an, la fiche l&apos;écrit sous le nom. Dans le bloc Photos,{" "}
              <UI>📷 Demander de nouvelles photos</UI> montre le mail puis l&apos;envoie (pas plus d&apos;une demande
              tous les 30 jours) ; la fiche écrit ensuite la date de la demande, puis « ✨ Photos refaites le… » quand
              la personne en a ajouté. La date est celle de l&apos;ajout sur la fiche, pas celle de la prise de vue.
            </>,
            <>
              Le calendrier de <strong className="text-text">disponibilités</strong> peut être rempli par toi
              ou directement par la personne via son lien (à copier dans <UI>Disponibilités</UI>).
            </>,
            <>
              Pour une personne <strong className="text-text">ajoutée à la main</strong> (sans compte), active
              l&apos;accès à l&apos;espace personnel et envoie-lui le lien de création de compte, pour qu&apos;elle
              se connecte et te réponde. Une personne qui a créé son compte elle-même se connecte seule : la fiche
              affiche « A créé son compte » et aucun lien ne lui est envoyé.
            </>,
          ]}
        />
        <Callout>
          <strong className="text-text">Deux onglets : Profils / Rôle.</strong> Les rôles sont une catégorie à
          part, toujours séparée — bascule d&apos;un clic en haut de la page. Coche <UI>Rôle (comédien·ne)</UI> sur un profil
          pour qu&apos;il apparaisse dans le second, jamais mélangé avec la figuration. Un profil qui joue aussi
          des rôles garde sa fiche (compte, photos) : <UI>Fait aussi des rôles</UI> la montre dans les deux, et
          ouvre la partie <UI>Agent</UI> du formulaire pour noter son agent.
          C&apos;est coché tout seul quand tu l&apos;envoies vers un rôle depuis les candidatures. Coché, le profil{" "}
          <strong className="text-text">reste dans la base commune</strong> : les autres équipes continuent de le
          voir et de le booker en figuration. Elles ne voient rien de ton casting (rôle, photos et vidéos de casting,
          notes du rôle), ni l&apos;agent sur la fiche.
        </Callout>
        <Callout>
          <strong className="text-text">Fiche incomplète.</strong> Depuis son espace, la personne voit
          « Ma fiche » automatiquement ouverte en édition, avec la liste des champs obligatoires manquants —
          pratique quand tu renvoies le lien de connexion justement pour lui faire compléter une info.
        </Callout>
        <Callout>
          <strong className="text-text">👁️ Aperçu.</strong> Depuis une carte ou une ligne, ouvre les bookings et
          les échanges (dont les réponses mail) sans quitter la page — <UI>‹</UI>/<UI>›</UI> font passer au
          profil suivant sans refermer, en restant dans les résultats déjà filtrés.
        </Callout>
        <Callout>
          <strong className="text-text">Fiche suivante.</strong> En ouvrant une fiche depuis la liste, le trombinoscope ou
          la carte, <UI>‹ Précédent</UI> et <UI>Suivant ›</UI> (ou les flèches ← → du clavier) font défiler les fiches
          complètes dans le même ordre, en gardant tes filtres. <UI>← Retour à la liste filtrée</UI> te ramène à la bonne
          page de résultats.
        </Callout>
        <MiniGrid
          items={[
            {
              title: "Vue Liste",
              body: "Pour filtrer par ville, véhicule, genre, âge ou compte Myrole — et, dans « Code postal & mensurations », par code postal ou n'importe quelle mensuration de la fiche (taille, poids, tours, veste/pantalon...).",
            },
            { title: "Vue Trombinoscope", body: "Pour parcourir les photos rapidement, comme un book. « 🔄 Infos », dans le coin d'une photo, retourne la carte : âge, taille, poids, ville, aptitudes et castings en cours au dos ; « 🔄 Photo » la remet à l'endroit." },
            {
              title: "📍 Vue Carte",
              body: "Les profils placés sur une carte d'après leur adresse, chacun avec son portrait (initiales sans photo), de même à côté du nom dans les listes des cartes (les adresses sont localisées au premier affichage, quelques secondes). Les repères proches se regroupent : zoome pour les séparer. Clique un repère pour ouvrir la fiche ou le sélectionner, ou bouge la carte puis « Sélectionner la zone visible » pour choisir d'un coup tous les profils d'un quartier, puis envoie-les en booking ou au casting. Les filtres (âge, taille, ville…) s'appliquent aussi à la carte.",
            },
          ]}
        />
      </GuideChapter>

      <GuideChapter
        id="annonces"
        icon={Megaphone}
        title="Annonces"
        audiences={["chef", "assistant"]}
        intro="Une annonce est l'offre publique que tu diffuses pour recruter des profils sur un projet — elle génère un lien de candidature et, si besoin, une affiche."
      >
        <Steps
          items={[
            <>
              <strong className="text-text">Annonces et candidatures au même endroit</strong> : la section{" "}
              <UI>Annonces &amp; candidatures</UI> montre tes annonces en cartes, rangées par projet (avec l&apos;image
              du projet) : état <UI>Ouverte</UI> / <UI>Fermée</UI> / <UI>🙈 Masquée</UI>, date, lieu, nombre de
              candidatures et combien sont <UI>📥 à trier</UI>. En haut, la recherche (titre, lieu, projet) et les
              boutons <UI>Toutes</UI>, <UI>Ouvertes</UI>, <UI>📥 À trier</UI>, <UI>🙈 Masquées</UI>,{" "}
              <UI>Fermées</UI> et un bouton par projet filtrent tout de suite ; <UI>Tout réafficher</UI> remet la
              liste entière. Un clic sur une carte ouvre l&apos;annonce sur ses candidatures. Juste en dessous du
              titre, <UI>📄 Détail de l&apos;annonce</UI> se déplie : lien public à copier,{" "}
              <strong className="text-text">affiche Instagram / Facebook</strong> (<UI>Partager l&apos;affiche</UI> sur
              téléphone, <UI>Télécharger</UI>, carré ou story), <UI>Télécharger le QR code</UI>, description, profils
              recherchés, questions. <UI>✏️ Modifier l&apos;annonce</UI> ouvre le formulaire dans une fenêtre et te
              ramène aux candidatures. <UI>📝 Questions, dates, moodboard</UI> (dans le détail) ouvre une fenêtre pour les
              profils recherchés, les questions, les dates et le moodboard, sans quitter les candidatures. Le rôle de
              casting lié et la suppression restent sur la page complète (<UI>Rôle lié, supprimer l&apos;annonce →</UI>).
            </>,
            "Crée l'annonce depuis un projet : titre, description, dates recherchées, questions éventuelles aux candidat·es (un clic sur une question proposée l'ajoute : celles de ton équipe, puis des questions courantes prêtes à l'emploi). Coche « Si la réponse est oui, demander de préciser » pour qu'un oui ouvre une case « Précise » obligatoire (ex. « Parles-tu une autre langue ? » → « wolof ») ; sur une question déjà posée, « + Demander de préciser ». La précision s'affiche avec la réponse dans Candidatures. Pour une question sans Oui / Non (ex. « De la part de qui viens-tu ? »), choisis « Réponse : ✍️ Réponse écrite » avant d'ajouter : la personne écrit sa réponse, obligatoire, et tu la lis dans Candidatures.",
            <>
              <strong className="text-text">Véhicule</strong> : coche <UI>🚗 Demander le véhicule</UI> dans
              l&apos;annonce (covoiturage, véhicule à l&apos;image) pour que le formulaire demande le type, la marque et
              une photo du véhicule. Décochée, rien n&apos;est demandé, et ni la photo ni la mention du véhicule
              n&apos;apparaissent dans les candidatures de cette annonce. La photo d&apos;un véhicule n&apos;est jamais
              dans un rôle de casting ni dans les galeries de photos : elle est dans la section{" "}
              <UI>🚗 Véhicule</UI> de la fiche.
            </>,
            <>
              Une nouvelle annonce est créée <strong className="text-text">🙈 masquée</strong> : elle n&apos;apparaît
              nulle part sur le site et son lien affiche « pas encore en ligne ». Prends le temps de la préparer
              (profils, questions, dates, moodboard), ouvre le lien pour voir l&apos;aperçu, puis clique{" "}
              <UI>Mettre en ligne</UI> en haut de sa page. Tu peux la remettre à l&apos;abri à tout moment avec{" "}
              <UI>Masquer l&apos;annonce</UI> (les candidatures déjà reçues restent).
            </>,
            <>
              Pour des proches de l&apos;équipe, coche <strong className="text-text">⭐ VIP</strong> dans le formulaire
              de l&apos;annonce : elle est en ligne et on peut y postuler, mais elle n&apos;apparaît ni sur la page
              d&apos;accueil ni dans l&apos;espace candidat·es. Seules les personnes à qui tu envoies le lien peuvent
              postuler. Elle porte l&apos;étiquette <UI>⭐ VIP · lien seulement</UI>.
            </>,
            <>
              Pour un tournage sur plusieurs semaines, ajoute une <strong className="text-text">période</strong>{" "}
              (du … au …) dans les dates de l&apos;annonce : un jour est créé par date (retire ceux sans tournage
              avec ×), et les candidat·es cochent seulement leurs <strong className="text-text">indispos</strong>{" "}
              sur un calendrier au lieu de répondre date par date. Sur l&apos;annonce, l&apos;accueil et l&apos;affiche,
              c&apos;est écrit «&nbsp;Période : du … au …&nbsp;» (et non «&nbsp;Dates&nbsp;»), pour que personne ne
              croie tourner tous les jours.
            </>,
            <>
              Coche le·s <strong className="text-text">type·s de profil recherché</strong> (Figurant, Silhouette,
              Doublure...) — affiché sur l&apos;annonce publique pour que les candidat·es sachent d&apos;emblée ce
              qui est recherché.
            </>,
            <>
              Pour une annonce <strong className="text-text">Figurant</strong> ou{" "}
              <strong className="text-text">Silhouette</strong>, le formulaire demande le{" "}
              <strong className="text-text">mail utilisé dans Myrole</strong> (souvent différent du mail Booking
              Extras), <strong className="text-text">facultatif</strong> par défaut. Coche « Mail utilisé dans Myrole
              obligatoire pour postuler » dans l&apos;annonce pour l&apos;exiger : la personne peut alors cocher « Je
              n&apos;ai pas d&apos;adresse dans Myrole ».
              Tu le retrouves dans la carte <strong className="text-text">Contact</strong> de sa fiche, en Base
              Profils.
            </>,
            <>
              Pour une annonce Figurant ou Silhouette, tu peux <strong className="text-text">cibler par lieu</strong> :
              indique l&apos;adresse du décor (ou un code postal, par exemple 75001) et un rayon en km. Dans les
              candidatures, une alerte rouge « <strong className="text-text">⚠ à 130 km du décor</strong> » apparaît
              sur les profils qui habitent au-delà du rayon (liste, trombi et tri rapide). Rien n&apos;est refusé et
              les candidat·es ne voient pas ce réglage. Les adresses sont converties en position par la Base Adresse
              Nationale (service public) : elles ne sont envoyées à aucun service privé.
            </>,
            <>
              <strong className="text-text">Profils recherchés</strong> (facultatif) : sur la page de l&apos;annonce,
              ajoute par exemple <UI>Couple</UI> et <UI>Agent de sécurité</UI>. La personne coche le ou les profils pour
              lesquels elle postule (plusieurs possibles). Un profil coché <UI>À deux (couple)</UI> lui fait saisir
              aussi son ou sa partenaire (nom, email, téléphone, date de naissance, genre,{" "}
              <strong className="text-text">adresse avec code postal et ville</strong>, 2 photos — tout obligatoire) :{" "}
              <strong className="text-text">une seule candidature, deux fiches</strong>. Le ou la partenaire reçoit
              par email le lien <UI>Crée ton compte</UI> ; si son email est déjà connu, sa fiche existante est reprise
              sans être modifiée (seule une adresse vide y est complétée, et ses photos ajoutées si elle n&apos;en avait
              aucune). S&apos;il ou elle a déjà son compte, un email le ou la prévient de cette inscription en couple (rien
              à faire de son côté ; il ou elle peut répondre pour être retiré·e).
            </>,
            <>
              Ajoute des photos de <strong className="text-text">moodboard</strong> pour donner le ton visuel
              recherché. La première sert aussi d&apos;image à l&apos;annonce sur la page d&apos;accueil du site et dans
              l&apos;espace candidat·e (sans photo : l&apos;image d&apos;annonce du projet, sinon le logo du site). Les 6
              annonces les plus proches en date s&apos;y affichent d&apos;abord, les autres derrière «&nbsp;Voir les
              autres annonces&nbsp;».
            </>,
            <>
              Copie le <strong className="text-text">lien public</strong>, télécharge le{" "}
              <strong className="text-text">QR code</strong> ou publie l&apos;
              <strong className="text-text">affiche</strong> : choisis <UI>Post carré</UI> ou <UI>Story</UI>,
              puis <UI>Partager l&apos;affiche</UI> (sur téléphone, ouvre directement Instagram, WhatsApp,
              Messages…), <UI>Télécharger</UI> ou <UI>Copier l&apos;image</UI>.
            </>,
            <>
              Pour personnaliser l&apos;affiche, ouvre <UI>Modifier</UI> sur l&apos;annonce. Trois blocs :{" "}
              <strong className="text-text">Fond</strong> (couleur, ou <UI>Origine</UI> pour le style de base),{" "}
              <strong className="text-text">Titre</strong> (police et couleur) et{" "}
              <strong className="text-text">Texte</strong> (police, couleur et taille des infos et de la
              description). <UI>Auto</UI> = blanc ou noir selon le fond, toujours lisible ; si une couleur choisie
              se lit mal, un avertissement propose de revenir en Auto. L&apos;aperçu (post ou story) se met à jour
              en direct ; rien n&apos;est enregistré avant <UI>Enregistrer</UI>.
            </>,
            "Les candidatures arrivent automatiquement dans Candidatures, classées par annonce.",
          ]}
        />
        <Callout>
          <strong className="text-text">Compte obligatoire pour postuler.</strong> La page d&apos;accueil du site
          présente Booking Extras et liste les annonces ouvertes ; on peut y créer son compte sans annonce (profil
          complet et photos). Sans compte, la personne remplit l&apos;annonce puis crée son mot de passe pour valider
          sa candidature ; si son email est déjà connu, elle doit d&apos;abord se connecter (mot de passe ou lien
          reçu par email) et revient sur l&apos;annonce avec ses infos déjà remplies. Si sa fiche a été ajoutée par
          l&apos;équipe sans compte (ajout rapide), pas de doublon : elle reçoit à cette adresse un lien{" "}
          <UI>Crée ton compte</UI> (valable 30 jours), choisit son mot de passe et revient sur l&apos;annonce. Les candidat·es se
          connectent sur <UI>Espace candidat·es</UI> (/compte/connexion) ; questions générales :
          bookingextras.support@gmail.com (cette adresse n&apos;est pas une adresse de candidature : le site l&apos;indique
          partout où elle apparaît, et aucune candidature envoyée par mail n&apos;est traitée). Une personne qui avait
          postulé ou été bookée avant que le compte soit obligatoire n&apos;a souvent jamais choisi de mot de passe : le
          formulaire l&apos;explique en haut et en bas, et lui propose soit de créer son mot de passe, soit de se connecter par
          lien email pour retrouver ses infos. Photos : chaque candidature garde les siennes (envoyées pour
          l&apos;annonce, ou reprises parmi celles du compte avec <UI>Mes photos</UI>).
        </Callout>
        <Callout>
          <strong className="text-text">Agent.</strong> Si l&apos;annonce coche le type{" "}
          <UI>Rôle</UI>, le formulaire de candidature demande en plus les coordonnées de l&apos;agent (nom,
          agence, email, téléphone) — ou <UI>Je n&apos;ai pas d&apos;agent</UI> si le·la candidat·e n&apos;en a
          pas.
        </Callout>
      </GuideChapter>

      <GuideChapter
        id="candidatures"
        icon={FileText}
        title="Candidatures"
        audiences={["chef", "assistant"]}
        intro="Le tri des réponses reçues sur tes annonces — chaque candidature garde ses photos, son selfie de vérification et ses réponses aux questions posées."
      >
        <Steps
          items={[
            <>
              <strong className="text-text">En haut de l&apos;annonce</strong> : <UI>🎬 Casting</UI> et{" "}
              <UI>📋 Bookings</UI> t&apos;emmènent directement au casting ou aux bookings du projet de l&apos;annonce ;{" "}
              <UI>← Toutes les annonces</UI> revient à la liste ; <UI>📄 Détail de l&apos;annonce</UI> et{" "}
              <UI>✏️ Modifier l&apos;annonce</UI> donnent accès à l&apos;annonce elle-même.
            </>,
            <>
              <strong className="text-text">Un onglet par étape du tri</strong> : <UI>📥 À trier</UI> (ouvert par
              défaut), <UI>✅ Retenu</UI>, <UI>🤔 Peut-être</UI>, tes onglets perso, <UI>👥 Tous</UI> et{" "}
              <UI>🚫 OUT</UI>. Chaque onglet affiche son nombre de profils avec les filtres en cours.{" "}
              <UI>＋ Onglet</UI> en crée un sur cette annonce seulement (les autres cheffes et tes autres annonces ne le
              voient pas). Pour le renommer : le petit <UI>✎</UI> dans l&apos;onglet (ou un double-clic sur son nom), tape
              le nouveau nom à la place, puis Entrée ou <UI>OK</UI> ; Échap ou <UI>Annuler</UI> referme sans rien
              changer.
            </>,
            <>
              <strong className="text-text">Profils recherchés</strong> : si l&apos;annonce en a (ex. Couple, Agent de
              sécurité), une rangée au-dessus du classeur filtre par profil (<UI>Tous les profils</UI>,{" "}
              <UI>👫 Couple</UI>…) avec son nombre ; le tri par onglet se fait dans chaque profil. Une candidature
              cochée pour deux profils apparaît dans les deux. Sur la carte : les profils cochés et{" "}
              <UI>👫 En couple avec Prénom NOM</UI>, avec son visage (un clic ouvre son aperçu dans une fenêtre, sans
              quitter la page ; la fenêtre garde son lien <UI>Fiche complète</UI>) et <UI>📷 Photos de Prénom</UI> (toutes
              ses photos en grand). La recherche trouve aussi le nom du
              ou de la partenaire. <strong className="text-text">Envoyer un couple en booking envoie les deux</strong>{" "}
              dans la même journée : chaque carte de la journée porte <UI>👫 En couple avec…</UI> (son aperçu, avec son
              booking du jour) et les deux cartes restent côte à côte.{" "}
              <strong className="text-text">S&apos;il manque le ou la partenaire</strong>, la journée te prévient : un
              encadré <UI>⚠️ Couples incomplets dans cette journée</UI> au-dessus de la liste, et{" "}
              <UI>⚠️ Pas dans cette journée</UI> (ou <UI>⚠️ Ne vient plus</UI>) sur la carte. <UI>＋ L&apos;ajouter</UI>{" "}
              met la personne dans la journée avec la même fonction, le même cachet et le même horaire, sans envoyer de
              message. <strong className="text-text">Tu peux aussi faire un couple toi-même</strong> : coche deux
              personnes de la journée, puis <UI>👫 Mettre en couple</UI> dans la barre du bas (rangée{" "}
              <UI>Ranger :</UI>) ; le couple vaut pour tout le projet. <UI>✂️ Séparer le couple</UI> enlève un couple fait
              ainsi (un couple venu d&apos;une candidature à deux reste attaché à sa candidature).{" "}
              <strong className="text-text">Sur le trombi</strong>, un couple sort côte à côte dans son groupe, avec{" "}
              <UI>👫 avec Prénom NOM</UI> sous chaque nom : pas besoin d&apos;écrire « Couple » dans la fonction. Dans le casting, la fiche montre aussi{" "}
              <UI>👫 En couple avec Prénom NOM</UI> (même aperçu sur place) et{" "}
              <UI>📷 Photos de Prénom</UI>. Sur le lien réal, la vignette montre les deux portraits côte à côte et la fiche
              ouverte montre les photos des deux ; dans <UI>👁️ Aperçu du lien</UI>, les photos du ou de la partenaire
              ont aussi leur <UI>✕ Retirer du lien</UI>. La fenêtre{" "}
              <UI>🎭 Ajouter au casting</UI> liste les couples de ta sélection (seule la personne cochée est ajoutée au rôle). Le
              lien réal l&apos;affiche aussi, et <UI>Envoyer en booking</UI> depuis le casting booke les deux (mêmes jours,
              fonction et cachet) : chacun·e est dans l&apos;export Myrole avec sa fiche de paie.
            </>,
            <>
              <strong className="text-text">Une seule barre de filtres</strong> : recherche par prénom, nom ou email,
              genre, âge, dispo par date, réponse à une question, et <UI>＋ Plus de filtres</UI> (Myrole, véhicule, code
              postal, mensurations). Les filtres actifs s&apos;affichent en dessous, chacun se retire d&apos;un clic sur{" "}
              <UI>×</UI>. La recherche signale aussi les personnes trouvées dans un autre onglet ou déjà envoyées dans une
              journée. Les boutons <UI>Trier :</UI> rangent par arrivée, nom, âge ou habitué·es, et s&apos;appliquent tout de suite ; quelqu&apos;un que tu connais se repère sur sa carte (« ✓ Déjà venu·e : 4 journées, la dernière le 12/11 sur HG » : journées confirmées déjà passées, sur tes projets) ; les actions sur la sélection (étiqueter, réserve, casting, booking) s&apos;ouvrent dans une fenêtre qui affiche le résultat et se ferme avec <UI>Fermer</UI> ; <UI>🖼️ Trombi</UI> /{" "}
              <UI>☰ Liste</UI> change l&apos;affichage.
            </>,
            <>
              <strong className="text-text">Vue carte</strong> (annonces Figurant et Silhouette seulement) : <UI>🗺️ Carte</UI>
              place sur une carte tous les profils de l&apos;onglet d&apos;après leur adresse. Coche-les sur la carte ou
              dans la liste, ou <UI>Sélectionner la zone visible</UI> après avoir zoomé, puis range, étiquette ou envoie
              en booking avec les boutons de la barre du dessus. Si l&apos;annonce cible un lieu, le décor et son rayon sont
              tracés, les personnes plus loin sont en rouge, et <UI>Cocher ceux hors du rayon</UI> les sélectionne d&apos;un clic.
            </>,
            <>
              Sur chaque carte : âge, ville, badge <UI>Habitué·e</UI> et dates. Passe la souris sur la photo, ou touche{" "}
              <UI>💬 Lire le message</UI> (iPad, téléphone) : elle se retourne et montre le{" "}
              <strong className="text-text">message de candidature</strong> en entier (il défile s&apos;il est long) et
              les réponses aux questions. <UI>↩ Revoir la photo</UI> la remet à l&apos;endroit. À côté, <UI>📷 Ses photos</UI>{" "}
              ouvre en grand toutes les photos de la personne (celles de sa candidature et de sa fiche) ; aussi en vue Liste. En vue <UI>☰ Liste</UI>, le message a sa colonne. Sous la photo, <UI>✅</UI> <UI>🤔</UI> <UI>🚫</UI> rangent la personne d&apos;un clic
              (re-cliquer la remet à trier). La <strong className="text-text">case blanche</strong> en haut à gauche de
              la photo coche la carte (vide tant que la carte n&apos;est pas cochée, pleine et noire une fois cochée) : dès qu&apos;un profil est coché, une{" "}
              <strong className="text-text">fenêtre d&apos;actions reste fixée en bas de l&apos;écran</strong> (même en
              descendant dans la liste) pour ranger d&apos;un coup dans n&apos;importe quel onglet, envoyer en booking,
              écrire, ajouter au casting, étiqueter, mettre en réserve, sortir un trombi ou des fiches mensuration.{" "}
              <UI>Annuler</UI> décoche tout.
            </>,
            <>
              <UI>⚡ Trier un par un</UI> : chaque personne s&apos;affiche en grand (photos, message en entier, dispos,
              réponses) et tu la ranges d&apos;un clic ou d&apos;une touche (<UI>1</UI> Retenu, <UI>2</UI> Peut-être…{" "}
              <UI>0</UI> la remet à trier), puis la suivante arrive toute seule. <UI>←</UI> <UI>→</UI> pour naviguer,{" "}
              <UI>↑</UI> <UI>↓</UI> pour les photos, <UI>Échap</UI> pour fermer. Les photos défilent aussi à la
              souris : <strong className="text-text">survole les vignettes</strong> sous la grande photo, ou utilise
              ses flèches <UI>‹</UI> <UI>›</UI> (ou un glissé à deux doigts sur le trackpad). Un clic sur le nom ou la photo
              d&apos;une carte ouvre cette même vue sur elle (Cmd/Ctrl-clic ouvre sa page détaillée).
            </>,
            <>
              <strong className="text-text">Une place par profil, comme dans un classeur.</strong> Chaque date de
              l&apos;annonce a son <strong className="text-text">onglet de journée</strong> (📅 Jeu 22/10), créé tout
              seul avec la date, à côté de Retenu, Peut-être et de tes onglets : ranger un profil dans une journée, c&apos;est
              le mettre dans cet onglet (il n&apos;a qu&apos;une place à la fois, rien n&apos;est créé dans Bookings). Pour
              changer un profil de place : <UI>📍</UI> sur sa carte (un tap, tous les onglets proposés), les boutons
              ✅ 🤔 🚫, les pastilles de date (touches <UI>A</UI> <UI>Z</UI> <UI>E</UI>… dans le tri un par un), ou coche
              plusieurs profils puis <UI>Ranger dans :</UI>. Dans un onglet de journée, un rappel indique le nombre en
              booking face au besoin et mène à la journée dans Bookings.
            </>,
            <>
              <strong className="text-text">Étiquettes.</strong> Pour ce qui ne change pas la place : Marc est dans
              « Jeu 22/10 » <em>et</em> a un vélo → <UI>＋ Étiquette</UI> sur sa carte (ou coche des profils puis{" "}
              <UI>🏷️ Étiqueter</UI> : <UI>＋ Poser</UI> / <UI>− Retirer</UI>, ou <UI>Créer et poser</UI> une nouvelle).
              Les étiquettes sont communes aux annonces d&apos;un même projet, et le menu{" "}
              <UI>🏷️ Étiquette</UI> de la barre de filtres retrouve tous les profils qui la portent, dans n&apos;importe
              quel onglet.
            </>,
            <>
              <strong className="text-text">Envoyer en booking.</strong> Coche des profils puis{" "}
              <UI>📋 Envoyer en booking</UI> : choisis la date, le booking est créé (en PER, rien n&apos;est envoyé aux
              figurant·es) et la personne quitte Candidatures. Le <strong className="text-text">cachet est obligatoire</strong>,
              la fonction peut attendre. <UI>Tout cocher</UI> dans un onglet de journée envoie toute la journée d&apos;un
              coup. <UI>📋 Envoyer en booking sur une autre date</UI> sert pour une date hors annonce. Pas décidé·es ?{" "}
              <UI>🗄️ Mettre en réserve</UI> les met de côté, à retrouver avec leurs dispos dans l&apos;onglet 🗄️ Réserve de Bookings.
            </>,
            <>
              <strong className="text-text">Écrire aux candidat·es</strong> : <UI>💬</UI> à côté d&apos;un nom, ou
              coche des profils puis <UI>💬 Message</UI> : message libre seulement (pas de modèles ici). Mail (depuis la
              boîte du projet, confirmation avant un envoi groupé) ou <UI>📱 En textos</UI>. Les trombis, eux, se font
              dans la journée de Bookings.
            </>,
            <>
              <strong className="text-text">OUT</strong> : la candidature disparaît de l&apos;annonce (« Tous » et
              les autres onglets) et n&apos;en reste la trace que dans l&apos;onglet <UI>OUT</UI>. La personne reçoit
              dans son espace : « Désolé, vous n&apos;avez pas été retenu·e pour l&apos;annonce … Un grand merci pour
              votre candidature, et à tout bientôt ! L&apos;équipe Booking Extras ». Sortie de OUT par erreur, le
              message est retiré.
            </>,
            <>
              <strong className="text-text">OUT</strong> : la candidature disparaît de l&apos;annonce (« Tous » et
              les autres onglets) et n&apos;en reste la trace que dans l&apos;onglet <UI>OUT</UI>. La personne reçoit
              dans son espace : « Désolé, vous n&apos;avez pas été retenu·e pour l&apos;annonce … Un grand merci pour
              votre candidature, et à tout bientôt ! L&apos;équipe Booking Extras ». Sortie de OUT par erreur, le
              message est retiré.
            </>,
            <>
              Depuis la fiche, <UI>+ Ajouter à un booking</UI> pour la faire passer directement en tournage, ou{" "}
              <UI>🎬 Envoyer en casting</UI> (choisis le projet, puis le rôle déjà créé, rangé en Rôles / Silhouettes / Doublures ; la fenêtre se ferme à l&apos;envoi et la fiche garde la trace « Envoyé·e dans … ») si tu veux d&apos;abord une vidéo. Astuce : sur la page de l&apos;annonce, choisis un <UI>🎬 Rôle lié au casting</UI> ; depuis ses candidatures, ce rôle est alors déjà sélectionné à l&apos;envoi.
              Les mêmes boutons, avec <UI>📇 Ajouter à mes contacts</UI>, sont aussi dans l&apos;aperçu{" "}
              <UI>👁️</UI> d&apos;un profil, depuis n&apos;importe quelle liste du site.
            </>,
          ]}
        />
        <Callout>
          <strong className="text-text">Filtres et ordre.</strong> Si l&apos;annonce a des dates, les pastilles{" "}
          <UI>Dispo le</UI> filtrent en un clic (plusieurs cochées = dispo sur toutes). La ligne <UI>Ordre</UI>{" "}
          classe par date de candidature, par âge ou met les habitué·es en premier. En plus du genre, du véhicule,
          de l&apos;âge et du compte Myrole, le panneau <UI>Code postal &amp; mensurations</UI> filtre par code
          postal ou par n&apos;importe quelle mensuration de la fiche.
        </Callout>
      </GuideChapter>

      <GuideChapter
        id="casting"
        icon={Video}
        title="Casting"
        audiences={["chef", "assistant"]}
        intro="Pour les rôles qui demandent une vérification avant booking : vidéo de présentation, photos ciblées, lien de bande démo."
      >
        <div>
          <p className="mb-2 text-sm font-semibold">Calibrer un rôle</p>
          <Steps
            items={[
              <>
                <UI>⚙️ Calibrer</UI> sur un rôle ouvre une fenêtre rangée en blocs : <strong className="text-text">Le rôle</strong>{" "}
                (nom, cachet, mode, jours de tournage), <strong className="text-text">Ce qu&apos;on demande aux candidat·es</strong>{" "}
                (date limite, vidéos, photos, questions, bande démo), <strong className="text-text">Document du rôle</strong> (PDF),{" "}
                <strong className="text-text">Qui voit le rôle</strong> (lien réal, agents : leurs champs n&apos;apparaissent que si{" "}
                <UI>Ouvert aux agents</UI> est coché) et <strong className="text-text">Mail d&apos;invitation</strong> (replié tant
                qu&apos;il n&apos;est pas personnalisé). <UI>Enregistrer</UI> reste visible en bas de la fenêtre. Les photos
                demandées s&apos;ajoutent avec <UI>+ Ajouter</UI> ou la touche Entrée, et se retirent avec ×.
              </>,
              <>
                <UI>Supprimer le rôle</UI> ne supprime jamais d&apos;un seul clic : une fenêtre demande confirmation. Si le
                rôle contient déjà des profils, elle dit ce qui sera perdu (liste des profils, statuts, notes, avis du réal,
                vidéos des selftapes) et il faut <strong className="text-text">écrire le nom du rôle</strong> pour confirmer.
                Un rôle supprimé part dans la <strong className="text-text">corbeille</strong> pour 30 jours.
              </>,
              <>
                <strong className="text-text">Corbeille (30 jours).</strong> Le bouton <UI>🗑 Corbeille</UI>, en haut du
                Casting comme dans le bandeau du projet côté Bookings, montre ce qui a été supprimé sur ce projet depuis
                30 jours : rôles, journées, personnes retirées d&apos;une journée — avec qui l&apos;a fait, quand, et le
                nombre de jours restants. <UI>♻️ Restaurer</UI> remet tout en place d&apos;un clic : un rôle revient avec
                ses profils, leurs statuts, notes, avis du réal et vidéos ; une personne retirée revient dans sa journée
                avec son statut, son cachet et son horaire ; une journée revient avec son lieu et ses réglages de
                convocation. Si quelque chose a pris la place entre-temps (un rôle du même nom, la même personne
                rajoutée à la journée), la fenêtre le dit et ne touche à rien. <UI>Effacer définitivement</UI> vide
                l&apos;élément tout de suite, après confirmation. Passé 30 jours, tout part pour de bon, vidéos
                comprises. La corbeille ne garde pas : un profil retiré d&apos;un rôle, une photo, une vidéo, un message.
              </>,
              <>
                <strong className="text-text">Partout sur le site, c&apos;est la même sécurité :</strong> un bouton qui
                supprime (photo, vidéo, créneau, tarif, pièce jointe, booking, annonce, essayage…) ouvre d&apos;abord une
                fenêtre <UI>Es-tu sûr·e ?</UI>. Rien ne part tant que tu n&apos;as pas cliqué <UI>Oui, supprimer</UI> ;{" "}
                <UI>Annuler</UI>, la touche Échap ou un clic à côté gardent tout.
              </>,
              <>
                <UI>+ Créer un rôle</UI>, donne-lui un nom, une{" "}
                <strong className="text-text">catégorie de cachet</strong> (Rôle / Silhouette / Doublure) et un{" "}
                <strong className="text-text">mode de casting</strong> (Présentiel / Selftape) — indicatif
                seulement, l&apos;envoi du lien selftape et l&apos;ajout au planning présentiel restent tous les
                deux disponibles quel que soit le mode choisi.
              </>,
              <>
                Choisis le nombre de vidéos et les photos demandées, et la date de tournage si elle est déjà
                connue. Renseigne aussi <strong className="text-text">« Jusqu&apos;au »</strong> si tu n&apos;as
                encore qu&apos;une période (« un ou deux jours de tournage entre le X et le Y ») plutôt qu&apos;une
                date précise — ça s&apos;affiche « Du X au Y » partout et se glisse automatiquement dans le mail
                d&apos;invitation.
              </>,
              <>
                Calibre une <strong className="text-text">date limite d&apos;envoi</strong> (optionnel) : elle
                s&apos;affiche sur la carte de chaque profil et dans le mail d&apos;invitation, et bloque
                l&apos;envoi côté candidat une fois passée.
              </>,
              "Personnalise, si besoin, le corps du mail d'invitation — sinon un message par défaut est généré avec le lien.",
              <>
                <strong className="text-text">Brouillon automatique.</strong> Ce que tu écris dans ce formulaire est
                gardé dans ton navigateur au fil de la saisie. Si la page se ferme ou plante avant{" "}
                <UI>Enregistrer</UI>, le formulaire te propose <UI>Reprendre mon brouillon</UI> à la réouverture. Il
                disparaît dès que tu enregistres.
              </>,
              <>
                Ajoute des <strong className="text-text">questions</strong> (une par ligne, ex. « Parlez-vous anglais
                ? ») : la personne répond oui / non (avec une précision si elle veut) en envoyant ses photos et
                vidéos. Les réponses s&apos;affichent sur sa carte, et sur le lien réal avec son âge, ses
                mensurations et les photos de son profil. Pour les rôles <strong className="text-text">silhouette</strong>{" "}
                et <strong className="text-text">doublure</strong>, le lien réal propose aussi d&apos;office les{" "}
                <UI>📏 Fiches de mensuration</UI> du rôle (sans téléphone ni email).
              </>,
            ]}
          />
        </div>
        <div>
          <p className="mb-2 text-sm font-semibold">Ranger les rôles dans des onglets</p>
          <Steps
            items={[
              <>
                En haut de la page, <UI>📥 Candidatures</UI> ouvre les candidatures des annonces du projet (directement
                l&apos;annonce s&apos;il n&apos;y en a qu&apos;une ; <UI>Voir les annonces de tous les projets</UI> pour
                élargir).
              </>,
              <>
                Les rôles s&apos;affichent en <strong className="text-text">cartes</strong> : le numéro et le nom, une
                bande de portraits des premiers profils (la dernière case compte les autres), où ils en sont (
                <UI>🎥 à traiter</UI>, <UI>✅ validés</UI>, <UI>⏳ en attente</UI>), la date limite avec ce qui manque (<UI>⏰ Selftapes avant le 14/01 : il en manque
                5</UI>, encadré la veille et le jour même), les selftapes que tu n&apos;as pas encore ouvertes (<UI>👀 3 selftapes à regarder</UI>), l&apos;état du rôle et les réglages{" "}
                <UI>👁️ Visible</UI> / <UI>🤝 Agents</UI>. Clique sur un portrait pour aller droit à ce profil : la
                carte se déplie et la page descend jusqu&apos;à lui. Clique ailleurs sur la carte pour déplier le rôle
                sur place, en grand. Tant que tu es dans ce rôle,
                une barre reste collée en haut de l&apos;écran : elle écrit son nom et le nombre de profils, et porte{" "}
                <UI>▲ Replier</UI> — pas besoin de remonter, et la page te ramène sur la carte du rôle. Avec plusieurs
                rôles dépliés, <UI>▲ Tout replier</UI> les range tous d&apos;un coup. Le nom du rôle est aussi écrit sur
                chaque carte de profil (<UI>🎭 Nom du rôle</UI>), sous le nom de la personne.
              </>,
              <>
                <UI>＋ Onglet</UI> crée un onglet à ton nom (« Épisode 1 », « Session 2 »…), propre au projet.
                <UI>👥 Tous</UI> montre tout, <UI>📥 Sans onglet</UI> les rôles pas encore rangés. Glisse une carte sur
                un onglet pour la ranger, ou choisis-le dans <UI>Ranger dans</UI> quand le rôle est ouvert. Supprimer
                un onglet ne supprime pas ses rôles. <UI>+ Créer un rôle</UI> range le nouveau rôle dans l&apos;onglet
                ouvert.
              </>,
              <>
                <strong className="text-text">Sur le lien du·de la réal</strong>, ces onglets apparaissent en haut
                (<UI>Tous</UI>, <UI>Épisode 1</UI>, <UI>Épisode 2</UI>…, avec le nombre de profils). En choisir un
                n&apos;affiche que cet épisode : ses profils validés, puis ceux à valider. La <UI>Liste artistique</UI>,
                les <UI>Fiches rôles validés</UI> et la <UI>Distribution</UI> du lien suivent l&apos;onglet choisi —
                c&apos;est le cast complet de l&apos;épisode. Sans onglet créé, le lien ne change pas.
              </>,
              <>
                Le <strong className="text-text">numéro</strong> en haut à gauche de chaque carte est l&apos;ordre du rôle :
                change-le (par exemple le Préfet en 3), il se place là et les autres se décalent. Les quatre boutons à
                côté de la recherche (<UI>À traiter</UI>, <UI>Sans profil</UI>, <UI>En attente de retour</UI>,{" "}
                <UI>Validé</UI>) comptent et filtrent ; la case <UI>Ce qui demande une action d&apos;abord</UI> remet en
                tête ce qui attend ta réponse. <UI>Mode</UI> trie les rôles Selftape ou Présentiel, et{}
                <UI>Sur le lien réal</UI> ne garde que les visibles ou les invisibles.
              </>,
              <>
                <strong className="text-text">Visible ou invisible pour le réal :</strong> le bouton{" "}
                <UI>👁️ Visible</UI> / <UI>🙈 Invisible</UI> sur chaque carte change un rôle d&apos;un clic, et{" "}
                <UI>👁️ Visibilité au réal</UI> rend visibles ou invisibles d&apos;un coup tous les rôles affichés (ou leurs
                profils) — l&apos;onglet, les filtres et la recherche en cours comptent, et une confirmation s&apos;affiche
                avant d&apos;appliquer.
              </>,
            ]}
          />
        </div>
        <Callout>
          <strong className="text-text">📂 Reprendre une photo du profil ou d&apos;une candidature.</strong> Dans la carte d&apos;un
          profil, sous chaque emplacement de photo vide (Portrait, Pied…), <UI>📂 Depuis son profil</UI> ouvre ses photos : celles de
          son profil, puis celles de chacune de ses candidatures, rangées par annonce. Un clic sur une photo la met à cet
          emplacement, comme si la personne l&apos;avait envoyée pour ce rôle — elle n&apos;a rien à renvoyer.{" "}
          <UI>📂 Ajouter une photo de son profil ou de sa candidature</UI> en ajoute une de plus. La croix <UI>×</UI> la retire du
          rôle sans effacer la photo de son profil.
        </Callout>
        <Callout>
          <strong className="text-text">Ranger les profils d&apos;un rôle.</strong> Par défaut, <UI>Ranger par</UI>{" "}
          <UI>Lien réal / selftape</UI> sépare le rôle comme la vue globale : <UI>👁️ Dans le lien réal</UI> d&apos;abord,
          puis celles et ceux pas encore présenté·es au réal, selon leur selftape : <UI>🎥 Selftape reçue</UI>,{" "}
          <UI>⏳ Selftape pas reçue</UI>, <UI>📅 Présentiel</UI> (dans chaque partie, par statut).{" "}
          <UI>Statut</UI> regroupe les profils sous des titres colorés avec leur nombre, du plus urgent au plus avancé : <UI>À traiter</UI> (la personne
          a tout envoyé, à relire), les relances et rappels, <UI>Incomplet</UI> (il manque des éléments),{" "}
          <UI>Complet</UI> (relu par l&apos;équipe), <UI>Validé</UI>, <UI>CONFIRMÉ</UI>, puis les indisponibles et annulé·es.{" "}
          <strong className="text-text">Selftape envoyée :</strong> dès qu&apos;une personne a terminé son envoi, sa carte
          porte la pastille <UI>🎥 Selftape envoyée · date</UI> sous son nom, quel que soit le statut que tu lui as donné, et
          dans le rangement <UI>Statut</UI> elle remonte en tête de son statut (le titre du statut dit combien ont envoyé).{" "}
          <UI>🎥 Selftapes envoyées</UI>, à côté de <UI>Voir</UI>, ne garde que ces profils ; un second clic les remet tous.{" "}
          <UI>Ranger par</UI> permet aussi <UI>Selftape / Présentiel</UI> (les selftapes, puis le présentiel jour par jour,
          dans l&apos;ordre des heures de passage, puis ceux dont le jour n&apos;est pas encore choisi) ou l&apos;
          <UI>Ordre alphabétique</UI> (ton choix est retenu sur cet ordinateur) ;{" "}
          <UI>Voir</UI> est un menu déroulant : il ne garde que les profils du statut choisi (<UI>Tout afficher</UI> pour revenir). <strong className="text-text">Les 14 statuts restent
          disponibles</strong> : un statut où personne n&apos;est ne s&apos;affiche pas (mais il reste dans le menu <UI>Voir</UI>), et le statut
          d&apos;un profil se change depuis sa carte. Chaque carte de profil montre sa photo en grand : un clic dessus,
          ou sur <UI>📷 N photos</UI>, ouvre <strong className="text-text">toutes ses photos</strong> (celles envoyées
          pour le rôle, son profil et ses essayages du projet), <UI>←</UI> <UI>→</UI> pour passer de l&apos;une à
          l&apos;autre. La case blanche en haut à gauche de la photo la coche (pleine et noire une fois cochée), et le menu du statut s&apos;ouvre sur
          la liste des statuts (celui en cours marqué ✓).{" "}
          <UI>Sélectionner le groupe</UI> coche d&apos;un coup tous les
          profils d&apos;un groupe (une partie ou un statut) : pratique pour leur écrire à tous ou changer leur statut. <UI>Retirer du rôle</UI> demande confirmation : il efface définitivement les photos, vidéos et notes de la personne pour ce rôle (sa fiche reste dans la base). Pour la garder sans l&apos;afficher, change plutôt son statut.
        </Callout>
        <Callout>
          <strong className="text-text">Deux fenêtres, deux usages.</strong> <UI>📹 Selftape (lien)</UI> sert à demander (ou redemander) le
          selftape : modèles <UI>Invitation (avec le lien)</UI> et <UI>Relance avec nouvelles indications</UI> (tu remplaces le passage
          marqué « À REMPLACER » par tes indications ; l&apos;envoi reste bloqué tant qu&apos;il y est), et chaque type garde SON dernier message.
          <UI>💬 Message</UI> sert aux messages communs (proposition, refus, infos…), sans lien. Tu peux renvoyer le même message avec le
          lien autant de fois que tu veux : dès que tu modifies le texte, les boutons « Envoyé » redeviennent disponibles.
        </Callout>
        <Callout>
          <strong className="text-text">« Déjà envoyé » sur le lien d&apos;un profil ? Rouvre son envoi.</strong> Quand quelqu&apos;un a
          transmis sa selftape, son lien répond <UI>Déjà envoyé</UI> pour toujours, même si tu le lui renvoies (casting repris,
          nouvelle version demandée). Dans la fenêtre <UI>📹 Selftape (lien)</UI>, un encadré jaune liste les profils sélectionnés dans ce cas, et les envois restent bloqués
          tant qu&apos;ils ne sont pas rouverts :{" "}
          <UI>Rouvrir l&apos;envoi</UI> fait refonctionner le même lien, leurs fichiers déjà reçus restent visibles jusqu&apos;à ce
          qu&apos;ils en renvoient, et <UI>À traiter</UI> / <UI>Complet</UI> repassent en <UI>Incomplet</UI> (les autres statuts
          ne bougent pas). Le statut d&apos;un profil ne ferme jamais son lien : tant qu&apos;il n&apos;a rien envoyé, il peut
          envoyer, même <UI>CONFIRMÉ</UI> ou <UI>Validé</UI>. Seule la date limite d&apos;envoi du rôle, une fois passée, ferme le
          lien (sauf pour les personnes relancées avec <UI>🔔 Rappel</UI> depuis la vue globale : voir ci-dessous).
        </Callout>
        <Callout>
          <strong className="text-text">📊 Vue globale : où en est tout le casting.</strong> Le bouton <UI>📊 Vue globale</UI>, en
          haut du Casting, montre tout le projet rôle par rôle (rôles, silhouettes, doublures). En tête de chaque rôle :
          sa date de tournage (<UI>🎬</UI>), combien de profils, la date limite d&apos;envoi, les selftapes (<UI>🎥 reçues</UI>, <UI>⏳ pas reçues</UI> et combien
          sont à relancer), le bouton pour relancer, et le nombre de profils par statut (mêmes noms que sur les cartes du
          Casting). Dessous, <strong className="text-text">une ligne par personne</strong>, rangées par statut : sa photo,
          son nom, où en est sa selftape (reçue le…, pas reçue, relancé·e le…, ou en présentiel) et son statut.{" "}
          <UI>Replier la liste</UI> ne garde que l&apos;en-tête du rôle. En haut, les mêmes onglets que le Casting : <UI>Rôles</UI>,{" "}
          <UI>Silhouettes</UI>, <UI>Doublures</UI>, puis les onglets du classeur (🗂️, <UI>📥 Sans onglet</UI>,{" "}
          <UI>👥 Tous</UI>). Dessous,{" "}
          <UI>🔍 Rechercher un profil ou un rôle</UI> : tape un prénom, un nom ou le nom d&apos;un rôle (sans te soucier des
          accents ni des majuscules) ; seuls les rôles et les personnes qui correspondent restent affichés, et un rôle trouvé
          par son nom garde toute sa liste. La recherche cherche dans tous les onglets à la fois. Dans chaque rôle, la liste se
          sépare en parties : <UI>👁️ Dans le lien réal</UI> d&apos;abord, puis celles et ceux pas encore présenté·es au réal,
          selon leur selftape : <UI>🎥 Selftape reçue</UI>, <UI>⏳ Selftape pas reçue</UI>, <UI>📅 Présentiel</UI> (avec le
          nombre de personnes dans chaque partie). <strong className="text-text">Sélection rapide :</strong> la case avant la
          photo coche la personne (<UI>☐ Cocher la partie</UI> et <UI>☐ Cocher tout le rôle</UI> cochent tout un groupe), et la
          barre du Casting apparaît en bas, avec les mêmes boutons : <UI>📹 Selftape (lien)</UI>, <UI>💬 Message</UI>,{" "}
          <UI>📨 Convocation</UI>, <UI>Statut</UI>, <UI>↪ Déplacer / Ajouter</UI>, <UI>📇 vCards</UI>, <UI>→ Booking</UI>,{" "}
          <UI>📅 Placer en présentiel</UI>. On coche dans un seul rôle à la fois : cocher dans un autre rôle repart de zéro.{" "}
          <strong className="text-text">Un clic sur une ligne
          ouvre la fiche rapide</strong> de la personne : son statut (à changer directement), où en est sa selftape et son
          lien d&apos;envoi, ses vidéos et ses photos (avec <UI>＋ Ajouter des vidéos</UI> et{" "}
          <UI>＋ Ajouter des photos depuis mon ordinateur</UI>, comme sur la carte du Casting ; le nom d&apos;une vidéo se
          change directement dans son champ (Entrée pour valider, Échap pour garder l&apos;ancien), et le numéro devant la vidéo
          ou la photo change sa place (tape la place voulue : les autres se décalent), la même sur le lien réal ; pour les photos, un clic ou la loupe 🔍 les ouvre en grand sur la page (← → pour les autres, Échap pour revenir), la pastille{" "}
          <UI>⭐ Vignette du lien réal</UI> montre la photo de sa vignette sur le lien réal et <UI>⭐ En vignette</UI> en choisit
          une autre), ce qui va sur le lien réal (<UI>👁️ Montré au réal</UI> ou{" "}
          <UI>🚫 Pas montré</UI>, et pour chaque vidéo ou photo <UI>👁️ Visible</UI> / <UI>🙈 Pas visible</UI>, rien
          n&apos;est supprimé ; <UI>🗑 Supprimer</UI> efface une vidéo ou une photo envoyée pour le rôle, après confirmation), les notes de l&apos;équipe, <UI>🔔 Le relancer pour sa selftape</UI> si
          elle n&apos;a rien envoyé, <UI>↪ Envoyer des vidéos / photos vers une autre carte</UI> (voir ci-dessous) et{" "}
          <UI>Sa carte complète dans le Casting →</UI> pour tout le reste. En haut de la fiche,{" "}
          <UI>← Prénom NOM</UI> / <UI>Prénom NOM →</UI> (ou les flèches ← → du clavier) passent à la personne d&apos;avant ou
          d&apos;après dans le même rôle, sans refermer la fenêtre. En haut de la page, les totaux du projet. La page se met à jour toute seule toutes les 30 secondes.{" "}
          <strong className="text-text">Rappel :</strong> en tête du rôle, <UI>🔔 Relancer les N</UI> ouvre la
          liste des personnes qui n&apos;ont encore rien envoyé (coche ou décoche), la date jusqu&apos;à laquelle leur lien reste
          ouvert, et le message, avec le lien de chacun·e. <strong className="text-text">Même si la date limite du rôle est
          passée</strong>, le lien se rouvre jusqu&apos;à cette date pour les personnes relancées seulement ; les autres restent
          fermé·es. Une étape de confirmation passe avant l&apos;envoi (par mail, agent en copie). Sur la carte du profil, son
          lien rouvert s&apos;affiche en <UI>🔔 Lien rouvert jusqu&apos;au …</UI>.
        </Callout>
        <Callout>
          <strong className="text-text">👀 Pas encore regardée.</strong> Une selftape reçue que tu n&apos;as pas ouverte porte cette mention sur
          la carte du profil, et la carte du rôle en donne le nombre. Clique dessus : la vidéo s&apos;ouvre et la mention
          disparaît. Chacun·e a son suivi : si un·e collègue l&apos;a regardée, elle reste à regarder pour toi. Une nouvelle
          version envoyée redevient « à regarder ».
        </Callout>
        <Callout>
          <strong className="text-text">🎬 Vidéos / photos : ce que le·la réal voit, profil par profil.</strong> Sur la
          carte d&apos;un profil, <UI>🎬 Vidéos / photos</UI> (ou un clic sur son nom) ouvre une fenêtre avec ses vidéos et ses
          photos : celles envoyées pour le rôle et celles de sa fiche (marquées « de sa fiche »). Sous chacune,{" "}
          <UI>👁️ Visible</UI> (le·la réal la voit sur le lien) ou <UI>🙈 Pas visible</UI> (elle reste ici, grisée, sans lui être
          montrée : rien n&apos;est supprimé). En haut, <UI>👁️ Montré au réal</UI> / <UI>🚫 Pas montré</UI> pour le profil
          entier. Dans la même fenêtre : le nom d&apos;une vidéo se change directement dans son champ, le numéro devant une
          vidéo ou une photo change sa place (comme avant sur la carte), <UI>⭐ En vignette</UI>, la loupe 🔍,{" "}
          <UI>＋ Ajouter des vidéos</UI>, <UI>＋ Ajouter des photos depuis mon ordinateur</UI>, les cases des photos que le rôle
          demande et qui manquent, <UI>📂 Ajouter une photo de son profil ou de sa candidature</UI>,{" "}
          <UI>↪ Envoyer ailleurs</UI> et <UI>🗑 Supprimer</UI> (avec confirmation ; les photos de sa fiche ne se suppriment pas
          d&apos;ici). <UI>← Prénom NOM</UI> / <UI>Prénom NOM →</UI> (ou les flèches ← → du clavier) passent au profil
          d&apos;avant ou d&apos;après du rôle, dans l&apos;ordre des cartes, sans refermer la fenêtre. Quand des vidéos ou des
          photos sont en <UI>🙈 Pas visible</UI>, la carte l&apos;écrit sous <UI>👁️ Visible</UI> / <UI>🙈 Invisible</UI> :{" "}
          <UI>🙈 Pas visibles au réal : 2 vidéos, 1 photo</UI> (un clic rouvre la fenêtre).
        </Callout>
        <Callout>
          <strong className="text-text">↪ Vidéos ou photos sur la mauvaise carte ? Envoie-les ailleurs.</strong> Une personne
          qui passe plusieurs rôles a tout mis sur un seul, ou une vidéo est arrivée sur le mauvais profil : dans la fenêtre{" "}
          <UI>🎬 Vidéos / photos</UI> de sa carte, <UI>↪ Envoyer ailleurs</UI> sous une vidéo ou une photo, ou{" "}
          <UI>↪ Envoyer des vidéos / photos vers une autre carte</UI> pour en choisir plusieurs (le même bouton est dans la
          fiche rapide de la vue globale). Dans la fenêtre : coche ce qui part, choisis la carte (<UI>Ses autres rôles</UI>,
          ou cherche un autre profil du projet par son nom ou son rôle), puis <UI>↪ Déplacer</UI> (retirées de cette carte)
          ou <UI>⧉ Copier</UI> (gardées ici aussi). Les vidéos gardent leur nom. Si la personne n&apos;avait rien envoyé
          pour ce rôle, <UI>Compter la selftape comme reçue</UI> (coché d&apos;office) la sort des relances et passe{" "}
          <UI>Incomplet</UI> en <UI>À traiter</UI>, comme un envoi fait par elle ; décoche-le si tu préfères.
        </Callout>
        <Callout>
          <strong className="text-text">＋ Ajouter des photos depuis ton ordinateur.</strong> Dans la fenêtre{" "}
          <UI>🎬 Vidéos / photos</UI> d&apos;un profil, <UI>＋ Ajouter des photos depuis mon ordinateur</UI> te laisse choisir ou glisser plusieurs photos d&apos;un
          coup (elles sont réduites avant l&apos;envoi), même quand toutes les cases du rôle sont déjà remplies ou que le rôle
          n&apos;en demande aucune. Elles apparaissent sous le nom « Photo ajoutée ». Si une personne a envoyé plusieurs photos
          pour la même case, la première remplit la case et les autres s&apos;affichent à côté : aucune n&apos;est cachée.
        </Callout>
        <div>
          <p className="mb-2 text-sm font-semibold">Lien spécial agent</p>
          <Steps
            items={[
              <>
                <UI>🤝 Agents</UI> (en haut de Casting) : tout est en haut de la page, sous forme de boutons qui ouvrent une fenêtre —{" "}
                <UI>✉️ Envoyer les liens par email</UI>, <UI>➕ Nouvel agent</UI>, <UI>🔗 Ajouter des profils par lien</UI> (un agent te propose des gens à l&apos;oral : colle les liens de leurs pages sur le site de l&apos;agence, ils arrivent dans « Propositions à traiter » avec nom et photos), <UI>📒 Répertoire des agents</UI> (tous les agents de l&apos;équipe, rangés par agence ou par nom ; <UI>👥 Ses profils</UI> montre en photos les fiches rattachées à chaque agent : recherche, coordonnées, site de l&apos;agence avec <UI>🌐 Aperçu du site</UI>, et assistant·e mis·e en copie des mails Casting ; propre à ton équipe, invisible des autres équipes du site ; toute l&apos;équipe ajoute et modifie, la cheffe peut supprimer) et <UI>🔗 Liens des agents</UI> (la liste, avec copier le
                lien, répliques d&apos;essai, couper et supprimer). Dans l&apos;onglet d&apos;un agent, tu retrouves aussi son lien à copier,
                ses répliques d&apos;essai et <UI>Couper le lien</UI>. <UI>Créer son lien</UI> pour chaque agent — tape son nom pour le retrouver dans
                ta base d&apos;agents (agence et email repris) ; un agent nouveau y est ajouté. Chaque agent a{" "}
                <strong className="text-text">son propre lien</strong> et ne voit jamais les propositions des autres. Coupe le lien
                quand tu veux ; le supprimer efface ses propositions en attente.
              </>,
              <>
                Choisis les rôles qu&apos;il voit : <UI>🤝 Agents</UI> sur chaque carte, ou <UI>👁️ Visibilité au réal</UI> →{" "}
                <UI>🤝 Ouvrir ces rôles aux agents</UI> pour tous les rôles affichés d&apos;un coup. Il voit le nom, la description du
                profil, l&apos;âge et la séquence (à renseigner dans <UI>Calibrer</UI> ou par l&apos;import CSV). Les{" "}
                <strong className="text-text">répliques d&apos;essai</strong> ne s&apos;affichent que si tu l&apos;autorises : agent par agent,
                ou pour tous d&apos;un coup avec <UI>Répliques visibles pour tous</UI> / <UI>cachées pour tous</UI>.
              </>,
              <>
                <UI>✉️ Envoyer les liens par email</UI> (bouton en haut de la page, il ouvre une fenêtre ; si tu la fermes sans envoyer,
                ton message et tes agents cochés sont gardés tant que tu restes sur la page) : coche plusieurs agents du projet (ou ajoute-en depuis ta base en tapant leur
                nom), relis le message — <UI>{"{agent}"}</UI>, <UI>{"{projet}"}</UI>, <UI>{"{lien}"}</UI> et <UI>{"{signature}"}</UI> sont
                remplacés pour chacun — et envoie : chaque agent reçoit son lien personnel, créé au passage s&apos;il n&apos;existait pas.
                Le message est déjà écrit, avec ce que Booking Extras sait du projet (série ou film, diffuseur, production, dates et
                lieu de tournage, remplis dans <UI>Projets</UI>) : une ligne dont l&apos;information manque disparaît, et un projet
                confidentiel n&apos;en révèle ni le diffuseur, ni la production, ni le lieu. C&apos;est une base : modifie le texte
                comme tu veux avant d&apos;envoyer (par exemple pour préciser le nombre de rôles ou de dates de tournage).
                Le message que tu as modifié est <strong className="text-text">retenu</strong> : la fois suivante, le formulaire se rouvre
                avec le dernier message envoyé pour ce projet, il ne revient pas au texte de départ (bouton <UI>↺ Texte du projet</UI>{" "}
                pour le retrouver). Chaque envoi est aussi <strong className="text-text">enregistré comme modèle</strong> : le menu{" "}
                <UI>Réutiliser un message déjà envoyé</UI> te permet de le recharger, y compris pour un autre projet de ton équipe, et{" "}
                <UI>Retirer ce modèle</UI> le supprime de la liste.
                Une confirmation liste les destinataires, et le résultat s&apos;affiche agent par agent (30 au maximum par envoi).
                Par défaut seul le lien part. Pour y joindre aussi les{" "}
                <strong className="text-text">PDF des rôles ouverts aux agents</strong> (extraits de scénario), coche{" "}
                <UI>Joindre les PDF des rôles ouverts aux agents</UI> : la liste des fichiers s&apos;affiche avec un bouton{" "}
                <UI>👁️ Aperçu</UI> pour les relire avant d&apos;envoyer (au-delà de 18 Mo en tout, rien ne part et le message te le dit).
              </>,
              <>
                L&apos;agent ouvre un rôle, <strong className="text-text">glisse les photos</strong> du comédien ou de la comédienne,
                indique prénom, nom, âge, taille, le lien vers sa page de comédien·ne et sa bande démo, et envoie. Une
                notification te prévient.
              </>,
              <>
                Dès que l&apos;agent envoie un profil, la personne <strong className="text-text">apparaît tout de suite dans le rôle du Casting</strong>{" "}
                (statut Proposé) : une fiche de ta base privée sans coordonnées personnelles, avec celles de l&apos;agent, ses
                photos, sa bande démo et la page de l&apos;agence (invisible du réal tant que tu ne la rends pas visible). La
                proposition reste aussi dans <UI>Propositions à traiter</UI>, pour le suivi : <UI>✓ Retenir</UI> la confirme
                (et la déplace si tu choisis un autre rôle) ; <UI>Refuser (retirer du rôle)</UI> la retire du Casting, avec ses
                photos (après confirmation). Les photos importées de sa page vont directement sur sa fiche. Les propositions
                plus anciennes, arrivées avant ce changement, gardent <UI>Ajouter au rôle</UI>.
                Si la personne proposée porte <strong className="text-text">le même prénom et le même nom qu&apos;un profil de la base</strong>, sa
                carte l&apos;annonce : <UI>⚠️ Même nom qu&apos;un profil de la base</UI>, avec l&apos;âge et la ville du profil (clique sur son
                nom pour ouvrir sa fiche et comparer). Rien n&apos;est jamais réuni tout seul, deux personnes peuvent porter le même
                nom. <UI>✓ C&apos;est la même personne</UI> (réservé aux chef·fes, avec confirmation) ne garde qu&apos;une fiche : le profil de
                la base, avec son compte et ses photos, auquel sont rattachés le rôle, les photos et vidéos de casting et
                l&apos;agent. Les autres équipes continuent de voir ce profil, sans ton casting, son agent ni sa page d&apos;agence ; sa
                bande démo rejoint sa fiche. On ne peut pas revenir en arrière. <UI>✕ Ce n&apos;est pas elle</UI> fait disparaître
                l&apos;alerte pour de bon.
                Les propositions sont rangées par <strong className="text-text">onglets, un par agent</strong> (avec le nombre à traiter),
                puis par <strong className="text-text">sous-onglets de rôle</strong> (un par rôle visé, plus <UI>Déjà traitées</UI>). Le menu <UI>Rôle</UI> de chaque proposition permet de la mettre dans{" "}
                <strong className="text-text">un autre rôle</strong> que celui visé par l&apos;agent. Le sous-onglet <UI>Déjà traitées</UI> garde la
                liste de ce que tu as accepté ou refusé. Dans l&apos;onglet d&apos;un agent, <UI>✉️ Faire un retour par email</UI> écrit
                à l&apos;agent : le message est pré-rempli avec ses profils retenus et refusés, tu le relis, le modifies, et l&apos;envoies.
                Quand l&apos;agent n&apos;a donné que le lien de sa page de comédien·ne, <UI>📥 Importer les photos de sa page</UI> lit cette
                page sans que tu quittes le site : les photos s&apos;ajoutent à la proposition (6 au maximum), avec le titre et la
                description de la page ; retire celles qui ne vont pas avec <UI>✕</UI>, et agrandis-les avec la loupe <UI>🔍</UI>. Le nom est
                <strong className="text-text">vérifié</strong> : si le prénom et le nom de la proposition ne figurent pas sur la page, rien n&apos;est
                importé, avec un avertissement et un bouton <UI>Importer quand même</UI> si tu as vérifié toi-même. Dans l&apos;onglet d&apos;un agent,{" "}
                <UI>📥 Photos pour toustes</UI> fait la même chose pour toutes ses propositions qui ont un lien de page, et dit pour chacune ce
                qui s&apos;est passé ; quand le nom n&apos;a pas été trouvé mais que ce sont les bonnes photos, clique sur{" "}
                <UI>Importer quand même</UI> sur sa ligne, ou <UI>Tout importer quand même</UI> pour toutes ces lignes d&apos;un coup. Certains sites bloquent les robots ou chargent leurs photos après coup : dans ce cas, ouvre la page avec le lien.
                L&apos;agent s&apos;est trompé de lien, ou n&apos;en a pas mis ? <UI>✏️ Mauvais lien ? Coller la bonne page</UI> (ou{" "}
                <UI>🔗 Ajouter sa page</UI>) : colle l&apos;adresse, puis <UI>📥 Enregistrer et importer ses photos</UI>. Les photos vont sur
                sa fiche, avec la même vérification du nom, et ce lien remplace celui de l&apos;agent (aussi sur la carte du Casting) — seulement
                si la page est confirmée : une page collée par erreur ne change rien. Ça marche aussi pour un profil déjà retenu, depuis{" "}
                <UI>Déjà traitées</UI>. Une photo retirée avec <UI>✕</UI> disparaît aussi de sa fiche.
              </>,
            ]}
          />
        </div>
        <div>
          <p className="mb-2 text-sm font-semibold">Importer plusieurs rôles d&apos;un coup (CSV)</p>
          <Steps
            items={[
              <>
                <UI>Importer des rôles (CSV)</UI>, à côté de <UI>+ Créer un rôle</UI>, puis choisis ton
                fichier. Une ligne du fichier = un rôle, avec les colonnes{" "}
                <strong className="text-text">Épisode, Rôle, Catégorie, Profil, Texte d&apos;essai</strong> (les
                lignes du haut — compteurs, ligne vide — sont passées toutes seules).
              </>,
              <>
                Le nom du rôle devient « Épisode · Rôle ». <strong className="text-text">Petit rôle</strong> et{" "}
                <strong className="text-text">Voix</strong> donnent la catégorie Rôle ;{" "}
                <strong className="text-text">Silhouette parlante</strong> et{" "}
                <strong className="text-text">Silhouette</strong> donnent Silhouette. Profil et texte d&apos;essai
                sont repris dans le mail d&apos;invitation du rôle, avec le lien d&apos;envoi ; les colonnes
                Remarques, Propositions et Statut n&apos;y sont jamais.
              </>,
              "Avant de créer quoi que ce soit, un aperçu liste tous les rôles. Les doublons (même nom dans le fichier, ou rôle déjà présent sur le projet) et les lignes incomplètes sont signalés et simplement passés. Les autres réglages prennent leurs valeurs par défaut — tu les ajustes ensuite avec Calibrer. Si le fichier a une colonne Épisode, une case te propose de créer un onglet par épisode et d'y ranger les rôles ; sinon les rôles vont dans l'onglet ouvert.",
              <>
                <strong className="text-text">Compléter des rôles déjà créés.</strong> Si le fichier contient des rôles qui
                existent déjà, une case <UI>Compléter aussi les rôles qui existent déjà</UI> remplit leur calibrage avec les
                textes du fichier (profil, âge, séquence, répliques d&apos;essai et message d&apos;invitation) : en une fois
                pour tous, au lieu de les calibrer un par un. Seules les cases encore vides sont remplies — ce que tu as
                saisi à la main n&apos;est jamais écrasé.
              </>,
            ]}
          />
        </div>
        <div>
          <p className="mb-2 text-sm font-semibold">Ajouter des profils et inviter</p>
          <Steps
            items={[
              <>
                Depuis Base Profils, Bookings ou Candidatures, sélectionne des profils puis{" "}
                <UI>Ajouter au casting</UI> — choisis le rôle existant dans le menu déroulant (au-delà de 10 choix, un champ <UI>🔍 Chercher…</UI> en haut du menu resserre la liste ; même chose dans <UI>↪ Déplacer / Ajouter</UI>).
              </>,
              <>
                Depuis le rôle lui-même : <UI>+ Ajouter un profil depuis la base</UI> ouvre une fenêtre de recherche. Tape un
                prénom, un nom, ou les deux (dans n&apos;importe quel ordre, sans te soucier des accents ni des tirets) : la
                fenêtre annonce combien de profils correspondent et les montre avec leur photo, leur âge et leur ville.
                S&apos;il y en a beaucoup, ajoute le nom de famille ou clique <UI>Afficher plus</UI>. <UI>＋ Ajouter</UI> met
                la personne dans le rôle sans fermer la fenêtre (tu peux en ajouter plusieurs à la suite) ; une personne
                déjà dans le rôle est marquée <UI>Déjà dans ce rôle</UI> ; une personne déjà dans un autre rôle du projet reste ajoutable, avec <UI>🎬 Déjà dans : …</UI> sous son nom. Si personne ne correspond, la personne n&apos;a pas
                encore de fiche : utilise <UI>⚡ Ajout rapide</UI>. Autre chemin, <UI>📋 Ajouter depuis une annonce</UI> : choisis l&apos;annonce du projet, et tu vois chaque
                candidat·e avec sa photo, son âge, sa ville, sa taille, son poids et son message. Les onglets de
                Candidatures sont repris (<UI>📥 À trier</UI>, <UI>✅ Retenu</UI>, <UI>🤔 Peut-être</UI>…, <UI>👥 Tous</UI>,{" "}
                <UI>🚫 OUT</UI>) pour n&apos;afficher que ceux que tu as gardés. Coche (ou <UI>Tout cocher</UI>, qui coche
                l&apos;onglet ouvert) puis <UI>Ajouter</UI>. Ceux déjà dans le rôle sont grisés.
              </>,
              <>
                Quelqu&apos;un qui n&apos;est pas dans la base ? Dans le rôle, <UI>⚡ Ajout rapide</UI> : une photo,
                prénom, nom, email et téléphone suffisent (enchaîne plusieurs personnes à la suite). La fiche va dans
                ta <UI>📇 Base casting</UI> ; envoie ensuite l&apos;invitation avec le lien : en envoyant ses photos
                et vidéos, la personne complète elle-même sa fiche (date de naissance, ville, mensurations).
              </>,
              <>
                Sélectionne les profils ajoutés, clique <UI>Invitation (avec le lien)</UI> puis{" "}
                <UI>Envoyer</UI> — l&apos;envoi est toujours manuel.
              </>,
              "Une fois la vidéo reçue, clique sur 🎬 Vidéos / photos de sa carte pour la visionner et zoomer les photos, dans une fenêtre sur la page.",
            ]}
          />
        </div>
        <Callout>
          <strong className="text-text">Envoi des vidéos : direct, sans compression.</strong> Le·la candidat·e
          choisit sa vidéo (ou glisse-la) et elle <strong className="text-text">part tout de suite</strong>, telle
          quelle, pendant qu&apos;il·elle remplit sa fiche : barre de progression avec le temps restant, reprise
          automatique si le réseau coupe, <UI>Annuler</UI> / <UI>Réessayer</UI> à tout moment. Le bouton{" "}
          <UI>Envoyer</UI> s&apos;active dès que la vidéo est arrivée.{" "}
          <strong className="text-text">Tout ce que le rôle demande est obligatoire</strong> : toutes les vidéos
          et toutes les photos (marquées d&apos;une *). S&apos;il manque quelque chose, la page dit quoi (« Il manque
          la vidéo 2 et la photo Profil ») et rien ne part ; seul le lien de bande démo est facultatif. Côté équipe, dans la fenêtre <UI>🎬 Vidéos / photos</UI> d&apos;un profil,{" "}
          <UI>＋ Ajouter des vidéos</UI> (ou glisse plusieurs fichiers) : elles partent l&apos;une après
          l&apos;autre dans l&apos;ordre choisi et s&apos;ajoutent toutes seules au profil, avec le nom du
          fichier (à changer ensuite sur la vidéo). Taille maximale : 2 Go par vidéo. Une fois la vidéo ajoutée au profil, le
          site l&apos;<strong className="text-text">allège tout seul en arrière-plan</strong> (720p, quelques minutes
          au plus) et remplace le fichier : rien à faire, et l&apos;original reste en place si l&apos;allègement échoue
          ou si la vidéo est trop lourde (plus de 300 Mo) ou trop longue (plus de 4 min). Les photos, elles, sont
          réduites avant l&apos;envoi.
        </Callout>
        <Callout>
          <strong className="text-text">Partage réal.</strong> Le lien{" "}
          <UI>Partage réal — Casting</UI> montre au réalisateur·ice les rôles et profils que tu as
          explicitement marqués visibles, jamais les infos de contact. Les profils <UI>Validé·e</UI> montent en haut,
          dans <UI>Profils validés</UI>, avec leur rôle et sa date sur chaque carte ; en dessous, <UI>Profils à valider</UI>
          reste en mode casting : un bloc par rôle (son nom et sa date) avec ses profils dessous, tant que tu ne les
          as pas mis en invisible (un rôle sans profil est simplement cité en bas). Sur téléphone, la page passe en deux
          colonnes de grandes cartes, avec des boutons plus gros. Chaque profil affiche{" "}
          <UI>Validé·e</UI> ou <UI>À valider</UI> selon son statut. Les boutons{" "}
          <UI>👁️ Visible</UI> / <UI>🙈 Invisible</UI> à côté de la catégorie du rôle (Rôle/Silhouette/Doublure)
          montrent ou cachent le rôle entier d&apos;un clic, sans passer par <UI>Calibrer</UI> — utile pour une
          silhouette que tu ne veux plus montrer. Le numéro à côté du nom du rôle est sa position (ici comme
          sur le lien réal) — change-le pour déplacer le rôle à cette place, les autres se décalent tout seuls.
        </Callout>
        <Callout>
          <strong className="text-text">Rôles, silhouettes, doublures : trois onglets.</strong> En haut de la page
          Casting, <UI>Rôles</UI> / <UI>Silhouettes</UI> / <UI>Doublures</UI> (avec le nombre de rôles et de profils) : chaque
          onglet a ses propres castings, et <UI>+ Créer un rôle</UI> propose la catégorie de l&apos;onglet ouvert.
          Le bouton <UI>Partager au réal</UI> (en haut à droite) ouvre deux liens : un <strong className="text-text">lien séparé</strong> pour la
          catégorie de l&apos;onglet (le·la réal ne voit que les silhouettes, par exemple), et un lien{" "}
          <UI>Tout le casting</UI> qui sépare les parties comme ici : le·la réal clique sur <UI>Rôles</UI>,{" "}
          <UI>Silhouettes</UI> ou <UI>Doublures</UI> en haut du lien (une partie à la fois, avec ses{" "}
          <UI>Profils validés</UI> puis <UI>Profils à valider</UI>). Un bouton n&apos;apparaît qu&apos;à partir du
          moment où un premier rôle de cette partie est visible au réal. Tu choisis : un seul lien pour tout, ou plusieurs
          liens séparés — chaque lien a ses propres réglages, son titre et son suivi, et les avis reçus restent sur le
          profil dans l&apos;espace casting.
        </Callout>
        <Callout>
          <strong className="text-text">Trois repères dans le Casting.</strong>{" "}
          <UI>⚖️ Comparer</UI> : coche de 2 à 4 profils d&apos;un rôle, le bouton apparaît à côté de{" "}
          <UI>Sélectionner les validés</UI> et ouvre une fenêtre avec leurs photos, leurs vidéos, leur âge, leur taille,
          leur statut et l&apos;avis du réal côte à côte (rien n&apos;est modifié dans cette fenêtre).{" "}
          <strong className="text-text">Qui a ouvert le lien</strong> : sous chaque lien de partage (lien réal, documents,
          essayages…), la ligne de suivi nomme directement les personnes, sans avoir à déplier :{" "}
          <UI>👁 Ouvert par Prénom (réal) le 30/12 à 14 h 05</UI>, ou <UI>👁 Personne ne l&apos;a encore ouvert</UI>. Une
          personne apparaît quand elle a donné son prénom sur le lien.{" "}
          <strong className="text-text">Disponibilité</strong> : quand un rôle a ses dates de tournage et qu&apos;un profil
          s&apos;est déclaré indisponible un de ces jours-là dans son espace, sa carte porte{" "}
          <UI>⚠️ Indisponible le 14/01</UI>. Sans indisponibilité déclarée, rien n&apos;est affiché : ce n&apos;est pas une
          garantie qu&apos;il ou elle est libre.
        </Callout>
        <Callout>
          <strong className="text-text">Aperçu du lien réal.</strong> Dans <UI>Partager au réal</UI>, les boutons{" "}
          <UI>👁️ Aperçu du lien</UI> ouvrent une page qui montre exactement ce que le·la réal voit : les rôles et les
          profils marqués visibles, avec les infos cochées dans les réglages du lien (âge, ville, taille…). Sous chaque
          photo et chaque vidéo, <UI>✕ Retirer du lien</UI> la cache au réal — elle reste grisée sur cette page et dans la
          fiche du profil, rien n&apos;est supprimé — et <UI>↩ Remettre</UI> la montre de nouveau. Ça vaut pour tous les
          liens où ce profil apparaît, et aussi pour la liste artistique, les fiches rôles, la distribution et les fiches
          mensuration du lien. Sous chaque photo, <UI>✕ Retirer des documents</UI> l&apos;exclut des documents du casting (liste
          artistique, fiches rôles, distribution, fiches mensuration) sans la retirer du lien : la photo marquée{" "}
          <UI>📄 Photo des documents</UI> est celle qui y apparaît — ta vignette si elle est autorisée, sinon la meilleure
          photo restante.
        </Callout>
        <Callout>
          <strong className="text-text">Réglages du lien réal.</strong> Dans <UI>Partager au réal</UI> (en haut à droite de la page
          Casting), tu choisis ce que le·la réal voit : <UI>Âge</UI>, <UI>Ville</UI>, <UI>Langues parlées</UI>, <UI>Taille</UI>,{" "}
          <UI>Autres mensurations</UI>, <UI>Réponses aux questions du rôle</UI> (le nom, les vidéos et les photos
          sont toujours montrés ; une info décochée n&apos;est même pas envoyée à la page), et ce qu&apos;il·elle peut
          faire : <UI>Avis Oui / Peut-être / Non</UI> sur chaque profil et <UI>Commentaires par profil</UI>. Un
          profil ouvre une <strong className="text-text">salle de visionnage</strong> : rien ne démarre à
          l&apos;ouverture ; <UI>Lancer la vidéo</UI> la lit <strong className="text-text">en plein écran</strong> (sans
          aperçu de photo avant), puis les vidéos <strong className="text-text">s&apos;enchaînent</strong>{" "}
          (essai suivant, puis profil suivant du rôle ; case <UI>Enchaîner les vidéos</UI> pour couper), avec ses
          essais en onglets, les photos, la fiche, puis son avis et ses commentaires ; flèches ‹ › pour passer au
          profil suivant du rôle. La barre du lecteur se masque toute seule pendant la lecture (elle revient au mouvement ou en pause). L&apos;avis et les commentaires par profil sont activés par défaut ; l&apos;avis Oui / Peut-être / Non disparaît sur un profil déjà validé. Les profils
          s&apos;affichent en cartes de taille raisonnable, même quand il n&apos;y en a qu&apos;un. Le prénom du·de la réal n&apos;est demandé qu&apos;au premier avis ou commentaire.
          Sur le lien, chaque réal voit aussi l&apos;avis des autres, avec leur prénom (<UI>? Peut-être · Romain</UI>,
          sous le nom du profil et dans sa fiche), et dans chaque rôle les profils se rangent d&apos;après les avis : les{" "}
          <UI>Oui</UI> d&apos;abord, puis les <UI>Peut-être</UI>, puis ceux sans avis, et à la fin ceux qui n&apos;ont
          que des <UI>Non</UI>. Le rangement se fait à l&apos;ouverture de la page : pendant le visionnage, rien ne bouge.
          De ton côté, les avis se voient à trois endroits : sur la carte repliée du rôle (<UI>🎬 Avis du réal : ? 3
          Peut-être</UI>), en tête de la carte du profil, sous son nom (<UI>? Peut-être · Martine</UI>), et en filtre
          dans le rôle ouvert (<UI>🎬 Avis du réal : ✓ Oui / ? Peut-être / ✕ Non</UI>, à côté de <UI>Voir</UI>) pour
          ne garder que ces profils. La carte montre aussi le nombre de commentaires, et chaque avis ou commentaire
          t&apos;envoie une alerte ; les commentaires par profil apparaissent aussi dans
          le fil <UI>💬</UI> du lien, avec le nom du profil.
        </Callout>
        <Callout>
          <strong className="text-text">Filtrer les profils.</strong> Au-dessus des rôles, filtre tous les
          profils du casting avec les boutons <UI>Mode</UI> (Selftape / Présentiel) et/ou <UI>Statut</UI> (appliqués dès le clic) — pratique pour
          repérer d&apos;un coup d&apos;œil, par exemple, tout ce qui reste <UI>Incomplet</UI> quel que soit le
          rôle.
        </Callout>
        <Callout>
          <strong className="text-text">Statut &amp; agent.</strong> Chaque profil a un{" "}
          <strong className="text-text">statut</strong> — <UI>Incomplet</UI> puis <UI>À traiter</UI> (se met
          tout seul dès que le candidat a fini d&apos;envoyer ce qui était demandé), et c&apos;est à toi de
          repasser en <UI>Complet</UI> une fois le contenu relu et validé — jamais automatique. Puis la même
          suite que les bookings jusqu&apos;à <UI>Validé</UI> (affiche un rond ✓ sur la photo). Sélectionne
          plusieurs profils (case en haut de chaque carte), ou <UI>Tout sélectionner</UI> au-dessus de la liste
          pour tous les prendre d&apos;un coup. Dès qu&apos;au moins un profil est sélectionné, une barre reste affichée en bas de l&apos;écran, où que tu sois dans la liste : <UI>Message</UI>, <UI>Statut</UI>, <UI>→ Booking</UI> et <UI>→ Présentiel</UI> ouvrent chacun une fenêtre, et <UI>📇 vCards</UI> télécharge d&apos;un coup les cartes de contact des profils sélectionnés (un fichier .vcf à ouvrir sur ton téléphone ou ton ordinateur pour les ajouter aux contacts ; le rôle et l&apos;agent éventuel sont en note, et les profils sans téléphone ni email sont signalés et ignorés). <UI>📇 Ajouter à mes contacts</UI> les range directement dans l&apos;app Contacts de ton Mac et de ton iPhone, sans doublon (voir Textos en masse → relais Mac). <UI>💬 Écrire à tous</UI> (à côté de Tout sélectionner) ouvre directement le message pour tous les profils du rôle. <UI>Sélectionner les validés</UI> ne prend que les profils au statut <UI>Validé</UI> : la fenêtre <UI>→ Booking</UI> les envoie alors dans les journées de booking (un booking par personne et par jour, du premier au dernier jour du tournage ; dates, fonction et cachet sont préremplis d&apos;après le rôle et modifiables). Les personnes déjà bookées ces jours-là sont comptées à part, sans doublon. Pour un rôle
          de catégorie <strong className="text-text">Rôle</strong>,{" "}
          <UI>+ Ajouter un agent</UI> apparaît sous chaque profil pour garder ses coordonnées à portée de main
          (agence comprise). En tapant son nom, les agents déjà rentrés une fois (sur n&apos;importe quelle
          fiche) apparaissent en suggestion — cliquer dessus remplit agence, email et téléphone d&apos;un coup.
          La base complète (Admin → Base Agents) reste réservée au compte propriétaire. Dès qu&apos;un profil a un
          agent (par exemple envoyé depuis le lien agent), le bloc <UI>🎭 Agent</UI> s&apos;affiche quel que soit le
          rôle (silhouette, doublure…) ; s&apos;il n&apos;a pas de coordonnées personnelles, 📞 💬 ✉️ sur la carte
          appellent ou écrivent directement à l&apos;agent (marqué <UI>🎭 Agent</UI>). Sa bande démo et la page de
          l&apos;agence s&apos;ouvrent depuis la carte : <UI>🎬 Bande démo ↗</UI> et <UI>🌐 Page agence ↗</UI>.
        </Callout>
        <Callout>
          <strong className="text-text">👁️ Visible / 🙈 Invisible.</strong> Un profil qui a envoyé sa vidéo
          n&apos;apparaît plus automatiquement au réal — passe-le en <UI>Visible</UI> pour qu&apos;il
          apparaisse sur le lien, même avant d&apos;avoir tout reçu : c&apos;est toi qui décides, pas un
          critère automatique. <UI>Invisible</UI> le retire du lien sans rien supprimer. Même logique au
          niveau du rôle entier (<UI>Visible sur le lien de partage réal</UI> en calibrant) : coche-la et le
          rôle apparaît tout de suite, même sans aucun profil visible dedans pour l&apos;instant — décoche-la
          et le rôle reste caché du réal, quels que soient les profils marqués visibles dedans.{" "}
          <UI>👁️ Tous visibles</UI> / <UI>🙈 Tous invisibles</UI>, au-dessus de la liste des profils, bascule
          d&apos;un coup tous les profils de ce rôle (pas les autres rôles du casting).
        </Callout>
        <Callout>
          <strong className="text-text">🖼️ Photo de la vignette.</strong> Sur la carte d&apos;un profil, le bouton{" "}
          <UI>🖼️</UI> choisit la photo affichée en vignette, parmi les photos de sa fiche et celles envoyées pour
          ce rôle. Elle s&apos;applique dans Casting, sur le lien réal, les trombis et les documents du casting
          (liste artistique, fiches rôles, distribution), et c&apos;est aussi la photo du profil dans le présentiel.{" "}
          <UI>Revenir à l&apos;automatique</UI> reprend la photo d&apos;essayage du projet, sinon le portrait.{" "}
          <strong className="text-text">Profil proposé par un agent :</strong> sans choix de ta part, c&apos;est la
          première photo envoyée par l&apos;agent pour ce rôle qui sert de photo principale, à la place du portrait de
          la fiche (souvent plus ancien). Pour{" "}
          <strong className="text-text">ajouter une photo</strong> sans ouvrir la fiche : le bouton <UI>📷</UI> de la
          carte (ou <UI>📷 Ajouter une photo</UI> quand il n&apos;y en a pas, ou dans la fenêtre <UI>🖼️</UI>), ou glisse
          une image depuis l&apos;ordinateur sur la photo de la carte. Elle s&apos;ajoute aux photos de sa fiche (portrait)
          et devient la photo de la carte.
        </Callout>
        <Callout>
          <strong className="text-text">D&apos;où vient chaque profil.</strong> Sous le nom, sur chaque carte du
          Casting : « 🤝 Proposé·e par » l&apos;agent (et son agence), « 🔗 Inscrit·e via le lien du rôle », « ⚡ Ajout
          rapide par » ou « ➕ Ajouté·e par » la personne de l&apos;équipe qui l&apos;a mis·e dans le rôle (avec
          « depuis sa candidature » ou « depuis Booking » quand c&apos;est le cas), et la date. Au Présentiel, la carte
          reprend cette origine et ajoute « 📅 Mis·e au présentiel par… ». Pour les profils ajoutés avant le
          08/12/2026, on ne sait pas toujours qui les a ajoutés : seule l&apos;origine connue s&apos;affiche. Ces
          mentions ne sont jamais montrées sur les liens de partage.
        </Callout>
        <Callout>
          <strong className="text-text">🎥 Selftape / 📅 Présentiel par profil.</strong> Chaque profil hérite du
          mode du rôle à l&apos;ajout, mais se rebascule individuellement d&apos;un clic — pratique pour repérer
          d&apos;un coup d&apos;œil qui doit recevoir un lien vidéo et qui doit avoir un créneau en présentiel.
          Sous un profil en Présentiel, le bouton <UI>📅 Choisir jour et créneau</UI> ouvre les journées et créneaux déjà
          créés : un clic sur un créneau le place (ou le déplace), sans aller sur la page de la journée. Le bouton affiche
          ensuite son jour et son heure (ex. <UI>📅 Jeu. 17/12 · 10h00</UI>). Pour plusieurs profils d&apos;un coup, coche-les
          puis <UI>📅 Placer en présentiel</UI> dans la barre du bas : choisis le jour, puis le créneau où ils vont tous. Pour
          les convoquer, coche-les puis <UI>📨 Convocation</UI> dans la même barre : le texte se remplit avec le jour,
          l&apos;heure et le lieu de chacun·e, et la carte affiche ensuite <UI>📨 Convoqué·e le …</UI>. Tout message envoyé avec
          l&apos;horaire (mail ou texto, quel que soit le modèle) compte comme convocation ; si elle est partie autrement
          (téléphone, agent…), clique <UI>📨 Pas convoqué·e : cocher</UI> sur la carte ou dans la journée. Qui a déjà été
          convoqué·e n&apos;est pas reconvoqué·e par « Convoquer tous » (bouton <UI>Renvoyer</UI> sur sa ligne). Tout
          le reste du présentiel s&apos;ouvre dans un volet sur le côté avec le bouton <UI>📅 Présentiel</UI>, en haut du
          Casting : créer les journées et leurs créneaux, puis <UI>Ouvrir la journée</UI> pour les convocations, le suivi
          des réponses, le planning par créneaux et le <UI>📄 Planning (PDF)</UI>. On ne quitte jamais le Casting. Repasser un profil en <UI>🎥 Selftape</UI> le sort du présentiel : son jour et son heure disparaissent (une
          confirmation le rappelle s&apos;il était déjà placé).
        </Callout>
        <Callout>
          <strong className="text-text">Vidéos du casting présentiel.</strong> Dans la journée, la carte{" "}
          <strong className="text-text">📹 Vidéos du jour</strong> sert de bac : depuis l&apos;iPhone, ouvre la journée et
          appuie sur <UI>📹 Déposer des vidéos</UI>, choisis toutes les vidéos d&apos;un coup ; elles partent l&apos;une après
          l&apos;autre (garde la page ouverte jusqu&apos;à <UI>Envoi terminé</UI>). Chaque vidéo montre une image tirée
          d&apos;elle-même et son heure de tournage (l&apos;heure où elle a été filmée, lue dans le fichier, pas l&apos;heure
          de l&apos;envoi : tu peux tout déposer le soir) : tu vois qui est dessus sans la lancer. Si l&apos;heure manque
          (<UI>Heure inconnue</UI>), range-la à la main. En dessous,{" "}
          <strong className="text-text">Les gens de la journée</strong> : photo, heure du créneau, nom, rôle et nombre de
          vidéos déjà rangées. Pour ranger, <strong className="text-text">glisse la vidéo sur la bonne personne</strong>{" "}
          (sur téléphone : touche la vidéo, puis la personne). Plusieurs vidéos de la même personne ? Touche-les pour les
          cocher (<UI>✓ Cochée</UI>, ou <UI>Tout cocher</UI>), puis touche la personne — ou glisse l&apos;une d&apos;elles :
          elles partent toutes. Les personnes du créneau de la vidéo sont marquées{" "}
          <UI>⭐ Créneau de la vidéo</UI>, et le bouton <UI>→ Prénom NOM</UI> sous la vidéo la range directement chez la
          personne la plus probable ; le déroulant <UI>Autre…</UI> (ou <UI>Chez qui ?</UI>) la range chez qui tu
          veux en un choix, et <UI>Ranger les N chez…</UI> fait pareil pour les vidéos cochées. <UI>▶ Voir</UI> la lance dans une fenêtre, avec les noms pour la ranger. La vidéo part
          dans la fiche du profil, avec ses selftapes (et donc sur le lien réal). Mauvaise personne ? <UI>↩ Annuler</UI>{" "}
          la remet aussitôt dans le bac (toutes les vidéos du lot si tu en avais coché plusieurs). Les ratés : <UI>🗑</UI> (avec confirmation). Dans la liste des journées,{" "}
          <UI>📹 N vidéos à ranger</UI> montre où il reste du travail.
        </Callout>
        <Callout>
          <strong className="text-text">Mails aux profils d&apos;un rôle.</strong> Quand un profil a un agent
          renseigné, son adresse est automatiquement mise en <strong className="text-text">copie</strong> à
          l&apos;envoi. Dans ce cas, le mail écrit <strong className="text-text">« Prénom NOM »</strong> à la place
          du prénom ({"{prenom}"}) et l&apos;ajoute au <strong className="text-text">sujet</strong> : un agent qui a deux
          talents au même prénom sait tout de suite duquel on parle (pareil pour une convocation en présentiel ; un
          texto, lui, garde le prénom seul). En calibrant le rôle, joins un{" "}
          <strong className="text-text">PDF</strong> (ex. extrait de script) : il part en pièce jointe à chaque
          mail envoyé depuis ce rôle, et avec le mail aux agents si le rôle leur est ouvert. Un bouton{" "}
          <UI>👁️ Aperçu</UI> (dans <UI>Calibrer</UI>, au moment d&apos;écrire au rôle et dans l&apos;envoi aux agents) ouvre le
          PDF dans une fenêtre pour vérifier ce qui part. Pour en charger{" "}
          <strong className="text-text">plusieurs d&apos;un coup</strong>, <UI>📎 Charger des PDF</UI> (à côté de l&apos;import
          CSV) : choisis ou glisse tous les fichiers ; chacun est rangé dans le rôle dont le nom ressemble au sien (nomme-les comme
          les rôles, par exemple « Le Migrant - Cousin.pdf ») ; tu vérifies, tu corriges un rôle dans la liste si besoin, tu relis
          chaque PDF avec <UI>👁️ Aperçu</UI>, puis <UI>Charger</UI>. Un rôle qui a déjà un PDF n&apos;est remplacé que si tu coches{" "}
          <UI>Remplacer aussi le PDF des rôles qui en ont déjà un</UI>. Le modèle <UI>Convocation présentiel</UI> remplit automatiquement{" "}
          {"{lieu}"} et {"{horaire}"} pour les profils déjà programmés en casting présentiel (sinon un texte à
          confirmer s&apos;affiche) — pas besoin de retourner sur la page du planning pour convoquer. Dans les
          mails de convocation, le rôle, le projet ressortent en <strong className="text-text">gras</strong>, la
          signature en <em>italique</em> — toujours en dernier, après le corps du message.
        </Callout>
        <Callout>
          <strong className="text-text">🖼️ Trombis.</strong> Vue photos plus grandes, rangée par rôle, avec les
          mêmes filtres que Bookings (genre, véhicule, Myrole, âge, statut), l&apos;agent (ou « SANS AGENT ») sous
          chaque profil, et un raccourci <UI>Validé·es uniquement</UI> pour ne montrer que les profils retenus.
          Exportable en PDF (<UI>Télécharger le PDF</UI> ou impression).
        </Callout>
        <Callout>
          <strong className="text-text">📋 Liste artistique / 🪪 Fiches rôles validés.</strong> Deux documents
          exportables en PDF et en Excel, dans le menu <UI>Documents</UI> en haut de la page — tous deux ne gardent que les rôles avec un
          comédien validé (les rôles pas encore tranchés n&apos;y apparaissent pas). La{" "}
          <UI>Liste artistique</UI> reprend ces rôles dans leur ordre d&apos;affichage, avec la photo du
          comédien et son agent. Les <UI>Fiches rôles validés</UI> font une fiche par rôle (grande photo,
          coordonnées, agent). Rends-les visibles et téléchargeables sur le lien réal via les cases à cocher
          dans <UI>Partager au réal</UI>, en haut à droite de la page.
        </Callout>
        <Callout>
          <strong className="text-text">📏 Fiche mensu (silhouettes et doublures).</strong> Sur un profil{" "}
          <UI>Validé</UI> d&apos;une silhouette ou d&apos;une doublure, le bouton <UI>📏 Fiche mensu</UI> ouvre sa fiche :
          rôle, téléphone, email, âge, mensurations et photos. Par défaut : un portrait, une photo en pied et un selfie
          (les plus récents, jamais la photo du véhicule). <UI>🖼️ Choisir les photos</UI> pour en mettre d&apos;autres :
          clique jusqu&apos;à 3 photos, dans l&apos;ordre voulu ; <UI>↺ Remettre par défaut</UI> annule. Même chose sur la
          fiche mensuration ouverte depuis un profil. <UI>Télécharger le PDF</UI> pour la joindre, ou{" "}
          <UI>📋 Copier le texte</UI> pour la coller directement dans un mail ou un message.
        </Callout>
        <Callout>
          <strong className="text-text">📅 Présentiel.</strong> C&apos;est un onglet du Casting, à côté de Rôles, Silhouettes et Doublures. Pour organiser une session de casting en
          présentiel plutôt que par vidéo : renseigne le <strong className="text-text">lieu</strong> de la
          journée (clique dessus, en haut de la page). Les flèches de part et d&apos;autre de la date, en haut,
          passent à la journée précédente/suivante sans repasser par la liste. Crée des{" "}
          <strong className="text-text">journées</strong> sur un calendrier puis des{" "}
          <strong className="text-text">créneaux</strong> horaires, exactement comme pour un essayage — mais sans
          lien de partage avec l&apos;équipe. Glisse les profils sur un créneau, sélectionne-les puis envoie une{" "}
          <strong className="text-text">convocation</strong> : {"{lieu}"} et {"{horaire}"} sont remplis
          automatiquement par profil (lieu de la journée, créneau assigné). Pour un profil qui a un agent, le
          mail part avec l&apos;agent en copie, ou à l&apos;agent seul s&apos;il n&apos;y a pas de contact direct
          (c&apos;est indiqué à côté du nom). Un·e <strong className="text-text">comédien·ne d&apos;une autre équipe</strong>{" "}
          (projet partagé entre équipes) reste visible sur le rôle, mais on ne peut pas lui écrire : la fenêtre d&apos;envoi le
          signale et grise son bouton — un·e administrateur·rice de son équipe peut te rattacher depuis Admin (
          <UI>Rattacher à mon équipe</UI>). Si l&apos;agent a un·e <strong className="text-text">assistant·e</strong> enregistré·e
          (bouton <UI>👤 Assistant·e</UI> à côté de l&apos;agent, sur la fiche ou la carte Casting), il ou elle est aussi en copie. Les envois Booking (figuration,
          silhouette, doublure, convocations, essayages) ne partent jamais à l&apos;agent. Comme au Casting, une barre reste en bas de l&apos;écran dès
          qu&apos;un profil est sélectionné (<UI>✅ Tout sélectionner</UI>, <UI>Sélectionner les validés</UI>) :{" "}
          <UI>📨 Convocation</UI>, <UI>💬 Message</UI> (avec tes modèles ; le texte du rôle chargé dans <UI>⚙️ Calibrer</UI> est joint au mail de chaque personne, case à décocher si besoin), <UI>Statut</UI>, <UI>📇 vCards</UI> et,
          pour les silhouettes et les doublures, <UI>→ Booking</UI> (les profils « Validé » de la journée partent
          en booking ; un rôle n&apos;y va jamais). Chaque carte montre où en est la personne : son statut dans le
          rôle au Casting, « 📨 Convocation envoyée le… » et <UI>Répondu</UI> — à cocher toi-même, ou coché tout
          seul quand elle clique sur le lien « 👍 Bien reçu » ajouté à la convocation. Une personne déjà
          convoquée n&apos;est pas reconvoquée par <UI>Envoyer à tous</UI> : <UI>Renvoyer</UI> sur sa ligne si
          besoin. Exporte le{" "}
          <UI>Planning (PDF)</UI> en mode <UI>Liste</UI> — le fil de la journée : l&apos;heure en grand, puis une carte par
          personne (photo, nom, rôle, téléphone) avec une zone <UI>Notes</UI> à remplir à la main ; la note déjà saisie sur
          le site y est reprise — ou{" "}
          <UI>Trombi</UI> (photos plus grandes, groupées par créneau) ; il s&apos;ouvre dans le même onglet,{" "}
          <UI>← Retour à la journée</UI> pour revenir. <strong className="text-text">Pause déjeuner :</strong> en générant
          les créneaux, coche <UI>🍽 Pause déjeuner</UI> (13 h – 14 h par défaut, à changer si besoin) : aucun créneau
          n&apos;est créé pendant la pause et l&apos;après-midi reprend à sa fin. Elle se règle aussi seule, sous{" "}
          <UI>Créneaux horaires</UI> (<UI>＋ Ajouter la pause déjeuner</UI>, <UI>Modifier</UI>, <UI>Retirer la pause</UI>),
          et s&apos;affiche à son heure sur le planning, en liste comme en trombi. <UI>📄 Textes du jour</UI> réunit les textes des
          rôles vus ce jour-là (le PDF chargé dans <UI>⚙️ Calibrer</UI>) dans un seul document à imprimer : une couverture
          avec le sommaire, puis pour chaque rôle une page de titre à son nom, avec qui passe et à quelle heure, suivie de
          son texte. <UI>👁️ Aperçu</UI> pour le voir avant, <UI>⬇ Ce rôle seul</UI> pour un seul texte ; un rôle sans
          texte est signalé « Pas de texte chargé ». Le rôle de chaque profil se modifie
          directement depuis la journée, et depuis la page Casting, sélectionne des profils dans un rôle puis{" "}
          <UI>→ Planning présentiel</UI> pour les envoyer d&apos;un coup vers une journée (et un créneau si tu en
          choisis un) sans repasser par la recherche nom par nom. Si une personne prévue en présentiel ne peut
          finalement pas se déplacer, envoie-lui simplement le lien selftape par mail comme pour un rôle
          classique — les deux options restent toujours ouvertes sur le même profil. Le menu déroulant{" "}
          <UI>Créneau</UI> (dans « → Planning présentiel ») affiche qui est déjà calé sur chaque horaire, pour ne
          jamais en mettre deux fois. La recherche <UI>+ Ajouter un profil</UI> depuis la journée ne propose que
          les profils déjà dans un rôle de ce projet — pas toute la base. Choisis un rôle dans le menu déroulant
          pour voir directement tous ses profils, sans même avoir à taper un nom.
        </Callout>
        <Callout>
          <strong className="text-text">Notes.</strong> Un petit champ sous chaque profil (rôle ou casting
          présentiel) pour noter une spécificité repérée — se sauvegarde tout seul en quittant le champ. Quand tu
          cliques dans le champ, <UI>🎤 Dicter</UI> apparaît dessous : tu parles, le texte s&apos;écrit à la suite de
          ce qui est déjà noté ; <UI>⏹ Arrêter la dictée</UI> enregistre la note. Le navigateur te demande
          l&apos;accès au micro la première fois. Le bouton ne s&apos;affiche que là où le navigateur sait dicter
          (Chrome, Safari, Edge) ; sur iPhone, le micro du clavier fait la même chose.
        </Callout>
        <Callout>
          <strong className="text-text">Changer un profil de rôle.</strong> Un profil mis dans le mauvais rôle (ou qui
          joue finalement un autre rôle) se déplace sans le retirer ni le rajouter : <UI>↪ Déplacer vers un autre rôle</UI>{" "}
          sous sa carte, puis le rôle du projet voulu. Son statut, ses notes, ses photos, ses vidéos et les avis du réal le
          suivent. Si le profil est déjà dans le rôle visé, le déplacement est refusé (retire-le de l&apos;un des deux).
          Pour qu&apos;il soit dans <strong className="text-text">deux rôles à la fois</strong>, ajoute-le au second depuis
          la Base Profils ou le bouton <UI>＋</UI> du casting, sans le déplacer.
        </Callout>
        <Callout tone="yellow">
          <strong className="text-text">Signature.</strong> Chaque message envoyé se termine par la signature du
          projet si elle est calibrée (Projets → Signature), sinon par ton nom — jamais une formule générique.
        </Callout>
      </GuideChapter>

      <GuideChapter
        id="bookings"
        icon={BookOpen}
        title="Bookings"
        audiences={["chef", "assistant"]}
        intro="Le cœur du tournage : qui est booké, sur quelle journée, à quel cachet, et où en est sa convocation."
      >
        <Steps
          items={[
            <>
              <strong className="text-text">Tout sur une seule page :</strong> Bookings s&apos;ouvre directement sur
              une journée — la prochaine à venir, ou la dernière si le tournage est passé. En haut, le bandeau du projet :{" "}
              <UI>Changer de projet</UI> à côté du titre « Bookings », le nom, le lieu et les dates, et à droite{" "}
              <UI>Vue globale</UI>, <UI>🕘 Activité</UI>, <UI>📄 Candidatures</UI>, <UI>🎬 Casting</UI>. Puis quatre onglets : <UI>🎬 Journées de tournage</UI>,{" "}
              <UI>👗 Essayages</UI>, <UI>🗄️ Réserve</UI> et <UI>✅ Liens de validation</UI>. Juste dessous, la rangée
              des journées (J1, J2…, <UI>← Précédente</UI>, <UI>Suivante →</UI>) : un clic change de journée, sans
              repasser par une liste. <UI>📍 Aujourd&apos;hui</UI> ramène à la journée du jour ; s&apos;il n&apos;y en a
              pas, le bouton s&apos;appelle <UI>📍 Prochaine journée</UI> (il disparaît quand tu y es déjà, ou une fois
              le tournage terminé). Sous la rangée, le nom de la journée ouverte, ses compteurs et ses boutons (
              <UI>+ Ajouter un profil</UI>, <UI>⚡ Ajout rapide</UI>, <UI>🔀 Nouvelle journée PDT</UI>,{" "}
              <UI>📋 Dupliquer la journée</UI>).
            </>,
            <>
              <strong className="text-text">Tournage sur plusieurs mois :</strong> dès que les journées s&apos;étalent
              sur plus d&apos;un mois, elles se rangent toutes seules par mois. Une ligne de boutons apparaît au-dessus
              de la rangée (<UI>Décembre 2026 · J1 à J6</UI>, <UI>Janvier 2027 · J7 à J10</UI>…) : un clic montre les
              journées de ce mois, sans changer de page. Le mois de la journée ouverte est choisi au départ, et reste
              repéré par la mention « journée ouverte » quand on regarde un autre mois. Tant que tout tient dans un
              seul mois, rien ne change.
            </>,
            <>
              <strong className="text-text">🔗 Lien de validation MES</strong> (onglet <UI>✅ Liens de validation</UI> de la page
              Bookings du projet) — la validation MES ne se fait que depuis Bookings : <UI>📅 Créer le lien de toutes les
              journées</UI> montre à la mise en scène chaque journée à venir (et les journées passées qui ont encore des
              profils à valider) avec les profils au statut{" "}
              <UI>Proposé MES</UI> (photos, âge, mensurations, fonction, jamais les coordonnées). Un profil qui change de
              statut quitte le lien. Elle répond{" "}
              <UI>✅ Oui</UI> ou <UI>🚫 Non</UI> et peut commenter ; le lien se met à jour tout seul. Dans la journée, le
              badge <UI>🎬 Validé MES</UI> s&apos;affiche à côté du nom. Dans chaque journée, les profils sont rangés en
              blocs séparés — <strong className="text-text">Silhouettes</strong>, <strong className="text-text">Doublures</strong>,{" "}
              <strong className="text-text">Figurant·es</strong> — d&apos;après le cachet du booking, écrit sur chaque
              carte ; la rangée <UI>Catégorie</UI> permet de n&apos;en garder qu&apos;une.
            </>,
            <>
              Choisis le projet puis la <strong className="text-text">journée</strong> dans la rangée — elle se crée
              aussi automatiquement dès le premier profil ajouté. Une journée vide (aucun booking) se supprime depuis
              la journée elle-même : <UI>🗑️ Supprimer la journée</UI>, puis <UI>Oui, supprimer</UI>. Bookings rouvre
              alors sur la journée la plus proche. Supprimée par erreur ? Elle reste 30 jours dans <UI>🗑 Corbeille</UI>{" "}
              (bandeau du projet), d&apos;où elle se restaure avec son lieu et ses réglages.
            </>,
            <>
              <strong className="text-text">Créer une ou plusieurs journées :</strong> au bout de la rangée des
              journées, <UI>＋ Journées</UI> ouvre un calendrier de deux mois dans une fenêtre, sans quitter la journée
              en cours. Clique les jours de tournage (<UI>Maj + clic</UI> sélectionne toute une période d&apos;un
              trait), puis <UI>Créer N journées</UI> : elles apparaissent aussitôt dans la rangée. Les jours déjà créés
              sont en vert (un clic ouvre la journée) et ne sont jamais modifiés ; la période du projet est légèrement
              teintée pour repérer les dates. Sur un projet sans aucune journée, ce calendrier s&apos;affiche
              directement à l&apos;ouverture de Bookings.
            </>,
            <>
              <strong className="text-text">Partir du dépouillement :</strong> dans ce même calendrier,{" "}
              <UI>📄 Importer un dépouillement (PDF)</UI> lit le dépouillement du plan de travail (rôles, silhouettes,
              figuration, doublures, jour par jour), quelle que soit sa présentation : jours datés (« lun. 1/03/2027 »
              ou « JOUR 1 - MERCREDI 15 MAI 2024 »), listes « Rôles : », « Silhouettes : », « 8 Figurants : » ou
              sections FIGURATION / SILHOUETTES / DOUBLURES avec des lignes « 2x Passants », ou tableau anglais
              « Extra&apos;s breakdown » (SI = doublures lumière, FE = silhouettes, EXTRA = figuration ; ce qui est entre
              crochets est déjà compté plus tôt dans la journée). Un Excel s&apos;exporte d&apos;abord
              en PDF (Fichier → Exporter en PDF). Le PDF est lu sur ton ordinateur, il n&apos;est pas envoyé sur le site. Une
              fenêtre montre ensuite ce qui serait écrit, et rien ne l&apos;est avant <UI>Appliquer</UI> :{" "}
              <strong className="text-text">1.</strong> les journées de figuration avec leurs besoins par fonction (le
              plus grand nombre demandé dans une séquence du jour, fonctions au singulier) ;{" "}
              <strong className="text-text">2.</strong> les dates de tournage des fiches du Casting, chacune face à sa
              ligne du document. Les correspondances sûres sont cochées ; celles « à vérifier » ne le sont pas : choisis
              la bonne ligne dans le déroulant, ou laisse la fiche sans date. Un rôle qui tourne en pointillé reçoit son
              premier et son dernier jour. <strong className="text-text">3.</strong> les doublures du document
              (« Doublures : Doublure GABRIEL ») : chacune devient un besoin de sa journée dans Bookings (une personne),
              et celles qui n&apos;ont pas encore de fiche sont proposées à l&apos;ajout au Casting, dans la catégorie
              Doublure, avec leurs dates. Les doublures cascade ne sont pas reprises (ce sont les cascadeurs). Au plan de travail suivant, réimporte le nouveau dépouillement : seules les
              journées qui ont changé sont proposées (« 5 × Badaud (au lieu de 3) »), les autres sont dites déjà à
              jour. Rien n&apos;est jamais effacé : un besoin que le document ne demande plus est signalé et laissé en
              place, à retirer toi-même si personne n&apos;y est booké. L&apos;import ne déplace personne : si une journée a
              déjà des profils, il le dit, et quand deux journées s&apos;inversent ou changent de date il le signale —
              emmène alors les profils avec <UI>🔀 Nouvelle journée PDT</UI>. Un PDF scanné (une image, sans texte) ne peut
              pas être lu.
            </>,
            <>
              Quelqu&apos;un qui n&apos;est pas dans la base ? Dans la journée, <UI>⚡ Ajout rapide</UI> : choisis une
              fois la <strong className="text-text">fonction</strong> et le{" "}
              <strong className="text-text">cachet</strong> (obligatoires, gardés pour toute la série), puis une
              photo, prénom, nom, email et/ou téléphone, et enchaîne les personnes. La fiche va dans la Base Profils{" "}
              <strong className="text-text">sans compte</strong>, et un mail (depuis la boîte du projet) lui propose de
              créer son compte en choisissant un mot de passe. Une fiche déjà connue (même email, ou même nom + même
              téléphone) est reprise, jamais dupliquée. Si quelqu&apos;un <strong className="text-text">ressemble</strong>{" "}
              (même nom aux accents ou tirets près, nom à une lettre près, même téléphone écrit autrement), un encadré{" "}
              <UI>⚠️ Cette personne est peut-être déjà dans la base</UI> montre sa photo, son âge et sa ville : rien
              n&apos;est créé tant que tu n&apos;as pas choisi <UI>✅ C&apos;est elle / lui</UI> (sa fiche est reprise,
              email ou téléphone manquants complétés) ou <UI>➕ Non, créer une nouvelle fiche</UI>. Sans email, aucun
              mail ne part.
            </>,
            <>
              <strong className="text-text">🗄️ Réserve</strong> (onglet <UI>🗄️ Réserve</UI> de la page Bookings du projet, en trombinoscope) : les
              profils qu&apos;on met de côté parce qu&apos;on ne sait pas encore quoi en faire, mais qu&apos;on
              recontactera peut-être. On y envoie depuis Candidatures (coche, puis <UI>🗄️ Mettre en réserve</UI> : ils
              quittent la liste) ou depuis une journée (coche, puis <UI>🗄️ Mettre en réserve</UI> : le booking est retiré
              de la journée, sans message). Chaque profil rappelle <strong className="text-text">où il a postulé</strong> et
              quand, et les <strong className="text-text">dates qu&apos;il a données dispo (✅) ou pas (🚫)</strong>, avec un
              lien vers sa candidature. Ils sont <strong className="text-text">classés par dispo</strong> (le plus de
              jours dispo d&apos;abord) et une ligne de dates <UI>✅ 22/10</UI>… ne garde que ceux dispo ce jour-là. Coche-les pour <UI>📋 Envoyer en booking</UI> (fonction et cachet obligatoires,
              ils quittent la réserve) ou <UI>↩ Retirer de la réserve</UI> (une candidature retirée revient dans
              Candidatures).
            </>,
            <>
              Renseigne <strong className="text-text">fonction</strong>,{" "}
              <strong className="text-text">cachet</strong> et <strong className="text-text">statut</strong>{" "}
              pour chaque profil (dont <UI>Proposé MES</UI>, <UI>Attente réponse booking</UI> en orange foncé,{" "}
              <UI>À rappeler</UI> en bleu foncé, <UI>À annuler</UI> en rouge pâle et <UI>Créneau proposé</UI> en jaune
              vif, aussi dans les déroulants du Casting et du présentiel). Un profil venu d&apos;une annonce
              du projet a un lien <UI>📄 Candidature</UI> (et <UI>📄 Voir sa candidature</UI> sur sa fiche booking) pour
              revoir ce qu&apos;il avait envoyé : message, photos, réponses aux questions. Dans <strong className="text-text">Besoins de la journée</strong>, ajoute les
              fonctions attendues avec leur quantité ; le <UI>✎</UI> d&apos;une fonction permet d&apos;en changer le
              nom ou la quantité (les profils qui l&apos;ont sont renommés avec). Toute fonction saisie (booking,
              besoins, candidature) est <strong className="text-text">enregistrée pour le projet</strong> et
              proposée ensuite dans les déroulants, par ordre alphabétique. Sur chaque profil, le déroulant{" "}
              <UI>Fonction</UI> propose d&apos;abord les <strong className="text-text">besoins de la journée</strong>, puis
              les autres fonctions du projet, ou <UI>➕ Nouvelle fonction…</UI> — une même fonction tapée autrement
              (« passant », « PASSANT ») reprend l&apos;orthographe enregistrée. <UI>⚙️ Fonctions du projet</UI>{" "}
              permet de retirer une faute de frappe de la liste. Chaque carte a aussi une case{" "}
              <strong className="text-text">Notes</strong> (spécificités, retours…), enregistrée en quittant le champ ;
              une fois dans le champ, <UI>🎤 Dicter</UI> te laisse la dire à voix haute au lieu de la taper (même
              bouton sous les notes d&apos;une fiche, d&apos;un booking et d&apos;un essayage).
            </>,
            <>
              Sur chaque carte, coche <UI>Répondu booking</UI> quand la personne accepte la proposition : elle
              passe en <strong className="text-text">CONFIRMÉ</strong>. Envoie ensuite les convocations
              (individuellement ou en masse) ; <UI>Répondu convocation</UI> se coche quand elle répond BIEN REÇU.{" "}
            </>,
            <>
              <strong className="text-text">Les réponses arrivent en bulles.</strong> Quand une personne de la journée
              répond à un message (convocation, proposition, message libre), une <strong className="text-text">bulle 💬</strong>{" "}
              se pose au-dessus de sa carte, avec le début de sa réponse. Clique dessus : une fenêtre montre ce qu&apos;elle a
              écrit en entier (le message d&apos;origine recopié par sa messagerie est replié), et tu fais tout au même
              endroit : changer son <strong className="text-text">statut</strong>, cocher <UI>Répondu booking</UI> ou{" "}
              <UI>Répondu convocation</UI>, <UI>✉️ Envoyer ma réponse</UI> si besoin (tes phrases toutes prêtes sont juste en dessous : un clic en écrit une
              dans la réponse, tu relis et tu envoies ; <UI>✏️ Changer mes phrases</UI> met les tiennes), puis <UI>✓ Traité</UI> : la bulle
              disparaît et la fenêtre passe à la personne suivante (<UI>Plus tard, personne suivante →</UI> la laisse en
              place). En haut de la journée, une ligne compte les réponses à traiter : <UI>Les passer en revue</UI> ouvre la
              première, <UI>Voir seulement ces profils</UI> ne garde à l&apos;écran que les personnes qui ont répondu, et{" "}
              <UI>Tout marquer traité</UI> retire toutes les bulles d&apos;un coup (les messages restent dans l&apos;historique de
              chaque profil). <UI>✉️ Vérifier les mails</UI> va relever la boîte mail tout de suite ; <UI>📱 Relever les textos</UI> va lire les réponses aux textos (jamais lues sans ce clic).{" "}
              <strong className="text-text">Répondre à un mail, c&apos;est comme depuis ta messagerie</strong> : si sa réponse
              est arrivée par mail, la tienne part dans la même conversation, avec le même objet et son message recopié
              dessous. Si elle a répondu depuis une autre adresse que celle de sa fiche, sa réponse arrive quand même dans sa
              bulle, avec l&apos;adresse utilisée signalée en haut ; ta réponse, elle, part à l&apos;adresse de sa fiche.
            </>,
            <>
              Dès que tu coches quelqu&apos;un, une <strong className="text-text">barre reste en bas de l&apos;écran</strong>, où que tu
              sois dans la liste : <UI>✏️ Modifier</UI> (statut, fonction, cachet, heure, indemnité ou majoration, dans une
              fenêtre), puis <strong className="text-text">Envoyer</strong> (convocation, message libre, lien espace perso,
              trombi, fiches, et <UI>📋 Copier les noms</UI> : la sélection en « Prénom NOM », une personne par ligne,
              à coller dans un mail ou un message), <strong className="text-text">Déplacer</strong> (changer de date, ajouter des dates,
              essayage, casting) et <strong className="text-text">Ranger</strong> (réserve, masquer, retirer). Après une
              modification de statut, de fonction, de cachet ou d&apos;heure sur la sélection, la barre reste en place
              avec ce qui vient d&apos;être fait (« 30 personnes modifiées : statut → CONFIRMÉ ») et un bouton{" "}
              <UI>↩︎ Annuler cette modification</UI> : chaque personne retrouve sa valeur d&apos;avant. Une ligne
              retouchée entre-temps, par toi ou un·e collègue, garde sa nouvelle valeur (la barre te dit combien). Elle
              s&apos;efface dès que tu coches quelqu&apos;un ou sur <UI>Fermer</UI>. Au-dessus de la
              liste, la recherche trouve quelqu&apos;un par prénom, nom, email ou téléphone ;{" "}
              <UI>Filtres et regroupement</UI> déplie les filtres fonction / cachet et le regroupement. Le texte de la
              convocation se règle dans <UI>⚙ Calibrer la convocation</UI>.
            </>,
            <>
              Pour <strong className="text-text">changer de date</strong>, coche le ou les profils puis{" "}
              <UI>🔀 Changer de date</UI> : choisis une autre journée du projet ou une nouvelle date. La convocation
              et le « bien reçu » repartent à zéro, et par défaut le statut repasse en PER pour que la personne
              reconfirme. <UI>📅 Ajouter des dates</UI>, lui, garde la date actuelle et en ajoute d&apos;autres.
            </>,
            <>
              <strong className="text-text">La convocation est partie et le plateau décale l&apos;heure</strong> (« 30
              minutes plus tard » à 20 h la veille) : <UI>⏱ Décaler la convocation</UI>, en haut de la journée pour
              tout le monde, ou dans la barre du bas pour les seules personnes cochées. Choisis le décalage (15, 30,
              45 minutes, 1 heure, plus tard ou plus tôt) ou <UI>Une heure précise</UI>, puis <UI>✉️ Mail</UI> ou{" "}
              <UI>📱 Texto</UI>. La fenêtre montre les heures avant et après, et le message tel qu&apos;il sera reçu.
              L&apos;heure et le message partent ensemble : les personnes déjà convoquées reçoivent « Changement
              d&apos;horaire » avec leur nouvelle heure et un lien « 👍 Bien reçu » — il n&apos;existe pas de bouton
              pour décaler sans prévenir. Celles qui ne sont pas encore convoquées changent d&apos;heure sans message
              (elle sera dans leur convocation). Qui a vu le changement se lit dans l&apos;onglet{" "}
              <UI>💬 Messages</UI>, bulle « Changement d&apos;horaire », avec les relances. Les personnes sans email
              (ou sans portable) sont nommées avant et après l&apos;envoi, pour les joindre autrement. Si rien ne part
              (boîte mail en panne, relais éteint), la fenêtre reste ouverte : <UI>🔁 Réessayer l&apos;envoi</UI> ou{" "}
              <UI>↩️ Remettre les anciennes heures</UI>. Dans tes propres messages, la variable{" "}
              <UI>{"{heure}"}</UI> écrit l&apos;heure de convocation de chaque personne.
            </>,
            <>
              <strong className="text-text">L&apos;heure ou le lieu a changé après la convocation</strong>, à la main cette
              fois : la carte le dit (« ⚠️ Convoqué·e à 07h00, maintenant 07h30 ») et une ligne en haut de la journée compte
              les personnes pas encore prévenues. <UI>Prévenir</UI> prépare le message avec la bonne information, par mail
              ou texto, avec « 👍 Bien reçu ». Si la personne l&apos;a su autrement, <UI>✓ Déjà prévenu·e</UI> retire
              l&apos;alerte sans rien envoyer.
            </>,
            <>
              <strong className="text-text">Demander les disponibilités</strong> (raccord, jours qui s&apos;ajoutent) :
              coche des figurant·es de la journée puis <UI>📅 Demander les dispos</UI> — ou coche des profils dans la
              Base Profils puis <UI>📅 Demander les disponibilités</UI>. Clique les dates à demander, ajoute un mot si
              tu veux : la fenêtre montre le mail avant l&apos;envoi (il part de la boîte mail du projet, 150 profils et 31 dates au
              plus). Chacun reçoit un lien personnel, sans compte, où il répond « Disponible » ou « Pas disponible »
              pour chaque date ; il peut corriger ensuite. Les réponses arrivent dans le bandeau du projet, bouton{" "}
              <UI>📅 Disponibilités</UI> : pour chaque date, qui est disponible, qui ne l&apos;est pas, qui n&apos;a pas
              répondu. <UI>＋ Ajouter à une journée</UI> envoie les disponibles d&apos;une date en booking,{" "}
              <UI>🔔 Relancer</UI> réécrit aux personnes sans réponse, <UI>🗑 Retirer la demande</UI> l&apos;efface
              après confirmation. Un « Pas disponible » est aussi noté dans le calendrier d&apos;indisponibilités de la
              fiche. Ce n&apos;est pas une convocation : personne n&apos;est booké tant que tu ne l&apos;ajoutes pas.
            </>,
            <>
              Pour <strong className="text-text">enlever quelqu&apos;un de la journée</strong>, coche-le·la puis{" "}
              <UI>🗑 Retirer de la journée</UI> (après confirmation, sans message envoyé). Retiré·e par erreur ?{" "}
              <UI>🗑 Corbeille</UI> (bandeau du projet) le·la remet dans la journée pendant 30 jours, avec son statut, son
              cachet et son horaire. Pour garder une trace,
              passe plutôt son statut en <strong className="text-text">Annulé</strong> : il·elle sort de la liste
              et des documents, mais reste consultable via <UI>Afficher</UI> (« indisponibles/annulés masqués »).
            </>,
            "Depuis la journée, tu accèdes aussi au covoiturage, aux essayages liés et aux documents à générer.",
          ]}
        />
        <Callout>
          <strong className="text-text">👁️ Aperçu du booking.</strong> Sur une ligne ou une carte de la journée, l&apos;œil
          ouvre une fenêtre sans quitter la page : le <strong className="text-text">booking du jour</strong> (heure de
          convocation, fonction, cachet, statut, convocation envoyée, réponse, note, essayage, autres dates), les{" "}
          <strong className="text-text">envois suivis</strong> avec leur « 👍 Bien reçu », les pièces jointes à la
          convocation et les <strong className="text-text">échanges sur ce projet</strong> (dont les réponses mail), puis
          tous ses bookings. <UI>‹</UI>/<UI>›</UI> (ou les flèches du clavier) passent à la personne suivante dans
          l&apos;ordre du tableau, avec tes filtres.
        </Callout>
        <Callout>
          <strong className="text-text">Une journée qui ressemble à une autre ?</strong>{" "}
          <UI>📋 Dupliquer la journée</UI> la recopie à une autre date : lieu, message de convocation, besoins, et au
          choix les profils calés (passés en PER pour reconfirmer, ou avec leur statut actuel). Les annulé·es ne sont
          pas repris et personne n&apos;est doublé.
        </Callout>
        <Callout>
          <strong className="text-text">Le plan de travail change ?</strong> Sur la journée concernée,{" "}
          <UI>🔀 Nouvelle journée PDT</UI> puis choisis la nouvelle date : un aperçu montre combien de profils vont
          basculer, qui a déclaré une indispo ce jour-là, et qui y est déjà calé·e (non touché·e). Tout le monde
          réapparaît sur la nouvelle journée en <strong className="text-text">À REBOOKER</strong> — les autres
          journées ne bougent pas. Coche <UI>Prévenir les profils</UI> pour leur envoyer le message (modifiable,
          gardé pour le projet ; e-mail en option), ou décoche-la pour un simple déplacement silencieux. Dès que tu
          changes le statut de quelqu&apos;un sur la nouvelle journée (CONFIRMÉ, Indisponible…), il·elle disparaît
          de l&apos;ancienne ; quand tout le monde est traité, le bandeau de l&apos;ancienne journée propose{" "}
          <UI>Supprimer cette journée</UI>.
        </Callout>
        <Callout>
          <strong className="text-text">Onglet Covoiturage.</strong> Glisse un profil sur un·e chauffeur·euse
          pour l&apos;ajouter comme passager·ère, ou classe-le·la en <strong className="text-text">PPM</strong>{" "}
          (par ses propres moyens — indemnité individuelle) ou <strong className="text-text">Transport en
          commun</strong>. Les profils restants (« Sans covoiturage ») sont groupés par code postal et triés par
          nom de famille, pour repérer qui habite dans le même coin. Coche plusieurs profils (case en haut à
          gauche de chaque photo) pour les glisser tous en même temps, et utilise les icônes 📞 💬 ✉️ pour
          joindre directement qui que ce soit. <UI>Appliquer à un autre jour</UI> recopie toute
          l&apos;organisation vers une autre journée du même projet, pour les profils raccord (booké·es les
          deux jours).
        </Callout>
        <Callout>
          <strong className="text-text">Covoiturage sur la carte.</strong> Dans l&apos;onglet Covoiturage, la vue{" "}
          <UI>🗺️ Carte</UI> place les personnes de la journée d&apos;après leur adresse (repère jaune 🚗 = conducteur·rice,
          losange noir = le lieu de la journée s&apos;il est reconnu comme une adresse). Coche les voisin·es sur la carte
          ou dans la liste — ou zoome sur un secteur puis <UI>Sélectionner la zone visible</UI> — choisis le·la
          conducteur·rice puis <UI>Affecter à cette voiture</UI> : c&apos;est la même organisation que le glisser-déposer.
          Les adresses sont localisées au premier affichage ; une adresse introuvable n&apos;apparaît pas sur la carte. En haut, <UI>🤝 Rapprochements proposés</UI> : la carte propose d&apos;elle-même de mettre ensemble les
          personnes qui habitent près l&apos;une de l&apos;autre (dans la voiture d&apos;un·e conducteur·rice proche s&apos;il reste
          de la place, sinon en formant une nouvelle voiture, conduite par celui ou celle qui a une voiture). Règle la
          distance max, <UI>Cocher</UI> pour les voir sélectionnés, <UI>Mettre ensemble</UI> pour valider, ou{" "}
          <UI>Tout appliquer</UI> pour les propositions sûres.
        </Callout>
        <Callout>
          <strong className="text-text">Pointage (le jour J).</strong> Dans une journée, onglet{" "}
          <UI>📄 Documents</UI>, tout en bas : le bloc <UI>✅ Pointage (le jour J)</UI> est fait pour le téléphone, à
          l&apos;accueil du plateau. En haut, le compteur («{" "}
          27 arrivé·es sur 31 attendu·es », « Il manque 4 personnes »). Les attendu·es sont les personnes qui ont{" "}
          <strong className="text-text">répondu à la convocation</strong> (« Bien reçu », ou la case{" "}
          <UI>Convoc</UI> cochée sur leur carte). Dessous, celles qui ne sont{" "}
          <strong className="text-text">pas encore arrivées</strong>, par ordre alphabétique, avec leur numéro à
          appeler d&apos;un toucher. Un appui sur <UI>✓ Arrivé·e</UI> note l&apos;heure et descend la personne dans la
          liste « Arrivé·es » ; <UI>↩︎ Pas arrivé·e</UI> corrige une case cochée par erreur. Le champ{" "}
          <UI>Chercher un nom</UI> retrouve quelqu&apos;un sans faire défiler. Vous pouvez pointer à plusieurs, chacun·e
          sur son téléphone : la liste se met à jour toute seule toutes les 20 secondes. Les personnes{" "}
          <strong className="text-text">confirmées qui n&apos;ont pas répondu à la convocation</strong> sont rangées en
          bas, repliées, et se pointent de la même façon (leur statut ne change pas) : une fois pointées, elles
          rejoignent la liste du haut. Les personnes pas confirmées et sans réponse, comme celles qui ne viennent plus,
          n&apos;apparaissent pas. Le bordereau d&apos;émargement papier
          est juste au-dessus, dans le même onglet.
        </Callout>
        <Callout>
          <strong className="text-text">Onglet Messages.</strong> À gauche, tous les profils de la journée en{" "}
          <UI>🖼️ Trombi</UI> ou <UI>☰ Liste</UI> : statut modifiable directement, pastilles (Proposition,
          Convoc, chaque message d&apos;info), filtres (<UI>💬 À traiter</UI>, proposition sans réponse, convocation
          sans BIEN REÇU, sans nouvelles, ont répondu). Un tap sur une carte la coche.{" "}
          <strong className="text-text">Quand quelqu&apos;un répond, une bulle 💬 se pose au-dessus de sa carte</strong>,
          comme dans l&apos;onglet Bookings : un clic ouvre sa réponse, tu changes son statut, tu lui réponds si besoin,
          puis <UI>✓ Traité</UI> retire la bulle et passe à la personne suivante (<UI>Les passer en revue</UI> ouvre
          la première). Au-dessus des cartes, <strong className="text-text">chaque message envoyé a aussi sa bulle</strong>,
          qui résume ce qu&apos;il a donné : réponses, sans nouvelles, bien reçu. Un clic ouvre le détail, rangé dans cet
          ordre : <strong className="text-text">⏳ Sans nouvelles</strong> en premier, avec le bouton{" "}
          <UI>🔁 Relancer</UI> (il demande confirmation, avec les noms, avant de renvoyer le message précédé de
          « Rappel : ») et <UI>Marquer reçu</UI> ; puis <strong className="text-text">💬 Ont répondu</strong>, avec le
          texte de chaque réponse ; puis ✓ Bien reçu. Un clic sur un nom ouvre tous ses messages. À droite, le panneau{" "}
          <strong className="text-text">Envois de la journée</strong> sert à écrire : coche des profils, puis{" "}
          <UI>✉️ Écrire un mail</UI> ou <UI>📱 Écrire un texto</UI>. Une{" "}
          <strong className="text-text">grande fenêtre</strong> s&apos;ouvre : à gauche le message (modèle, nom du
          message comme Parking ou Horaire avancé, objet, texte, lien <UI>👍 Bien reçu</UI> si tu le demandes) ; à
          droite la liste des destinataires (celles et ceux sans email ou sans numéro sont signalés : ils ne recevront
          rien) et l&apos;<strong className="text-text">aperçu</strong> du message tel que le lira la personne choisie dans{" "}
          <UI>Aperçu pour</UI>, prénom, date et lieu déjà remplacés. <UI>✉️ M&apos;envoyer un essai</UI> t&apos;envoie ce mail à toi seul·e, avec ses pièces jointes (objet précédé de « [Essai] », rien n&apos;est noté dans les échanges) ; le bouton existe aussi dans les fenêtres d&apos;envoi de Bookings, du Casting et des Candidatures. <UI>Envoyer à N personnes</UI> demande toujours
          une confirmation. Si tu fermes la fenêtre pour cocher d&apos;autres profils, ton texte est gardé. Sur la
          page que la personne ouvre avec son lien « 👍 Bien reçu », un bouton{" "}
          <UI>📅 Ajouter à mon agenda</UI> pose la journée dans le calendrier de son téléphone (date, heure de
          convocation, lieu, rappel la veille) — tant que la journée est à venir et qu&apos;elle y est toujours
          attendue ; la date et l&apos;heure sont celles du booking au moment où elle clique. <UI>📍 Itinéraire</UI> ouvre
          le lieu de rendez-vous dans l&apos;application de cartes de son téléphone. Les
          personnes en <strong className="text-text">À REBOOKER</strong> sont aussi dans l&apos;onglet : après un
          changement de date, c&apos;est à elles qu&apos;il faut écrire.
          Les réponses par mail sont relevées toutes seules dans la boîte d&apos;envoi du projet (sans les marquer
          lues dans Gmail) ; une fois traitée, <UI>✓ Marquer comme lu dans Gmail</UI> la passe en lu dans la boîte.
          Les réponses par texto, elles, ne sont lues que sur demande : <UI>📱 Relever les textos</UI> (relais Mac installé
          et autorisé à lire Messages, Mon compte → Textos) ; sinon, à marquer à la main. <UI>Ouvrir ses messages</UI> ouvre la fiche
          du profil : statut, <UI>Répondu booking</UI> (passe en CONFIRMÉ), <UI>Répondu convocation</UI> (carte en
          jaune), chaque message d&apos;info, et l&apos;<strong className="text-text">historique des messages</strong> rangé par journée
          (celle que tu regardes d&apos;abord, puis les autres), chaque message envoyé avec les réponses qu&apos;il a
          reçues en dessous ; un clic sur un message le déplie. En bas, une réponse rapide par mail ou par texto.
          Sur iPad debout et téléphone, le bouton <UI>✉️ Envois</UI> en bas à droite ouvre le panneau.
        </Callout>
      </GuideChapter>

      <GuideChapter
        id="essayages"
        icon={Shirt}
        title="Essayages"
        audiences={["chef", "assistant"]}
        intro="Le planning HMC (habillage / maquillage / coiffure) et le suivi des numéros de costume par figurant·e."
      >
        <Steps
          items={[
            <>
              Calibre le <strong className="text-text">lieu d&apos;essayage</strong> une fois pour le projet : il vaut pour
              toutes les journées et tous les messages. Si tu le changes ensuite, tout le monde suit — sauf les
              personnes à qui tu as donné un autre lieu avec <UI>📍</UI> sur leur carte.
            </>,
            <>
              Crée les <strong className="text-text">journées</strong> sur le calendrier, puis ajoute les profils :{" "}
              <UI>+ Ajouter un profil</UI> dans la journée, ou depuis Bookings avec <UI>👗 Envoyer à un essayage</UI>.
            </>,
            <>
              Génère les <strong className="text-text">créneaux</strong> (heure de début, de fin, durée, nombre de
              personnes), puis glisse chaque profil sur son créneau.
            </>,
            <>
              Suis chaque personne : <UI>Proposition</UI>, <UI>Répondu</UI>, <UI>Confirmation</UI>, puis statut{" "}
              <UI>fait</UI> une fois l&apos;essayage passé.
            </>,
            <>
              Le <strong className="text-text">numéro de costume</strong> est attribué tout seul quand l&apos;essayage
              passe à <UI>fait</UI> : H01, H02… pour les hommes, F01… pour les femmes, N01… (non-binaire), A01… (autre
              ou non renseigné). Une personne garde le même numéro sur tout le projet. Clique sur{" "}
              <UI>Costume H01</UI> (ou <UI>+ N° costume</UI>) pour le saisir ou le corriger à la main : deux personnes
              ne peuvent pas porter le même. Il réapparaît sur les fiches de plateau.
            </>,
          ]}
        />
        <Callout>
          <strong className="text-text">Lien pour la costumière</strong> : en bas de la page Essayages,{" "}
          <UI>Créer un lien de partage</UI> donne un planning en lecture seule, sans compte, avec les essayages
          confirmés et faits, rangés par créneau (les personnes sans heure en dernier), le numéro de costume, le
          planning et les fiches mensuration à télécharger. Sous le lien, des cases règlent ce qu&apos;il montre
          (téléphone et email, âge, ville, dates de tournage, notes) et si la costumière peut commenter un profil.
        </Callout>
      </GuideChapter>

      <GuideChapter
        id="documents"
        icon={FolderOpen}
        title="Documents de plateau"
        audiences={["chef", "assistant"]}
        intro="Générés automatiquement depuis les données déjà saisies — plus de mise en page à la main pour chaque journée."
      >
        <MiniGrid
          items={[
            { title: "Trombinoscope", body: "Photos + infos choisies, groupées par heure et par cachet." },
            { title: "Fiches mensuration", body: "Une fiche par personne, avec ses trois photos et ses mesures." },
            { title: "Trombi HMC", body: "Variante pour l'équipe habillage/maquillage/coiffure." },
            {
              title: "Trombi covoiturage",
              body: "Un groupe par conducteur·rice avec ses passagers, un groupe PPM, un groupe Transport en commun, puis le reste trié par code postal croissant (masquable). Bascule Trombi/Liste pour une version texte sans photos.",
            },
            { title: "Liste d'appel, bordereau, vCards", body: "Depuis Bookings → Documents, un onglet par type de document. Les vCards existent en deux versions : tout le monde (tous les bookés du jour, sauf les indisponibles et les annulé·es) ou seulement les confirmé·es du jour. ; « 📇 Ajouter à mes contacts » range les mêmes personnes directement dans l'app Contacts de ton Mac et de ton iPhone, sans doublon (relais Mac)." },
          ]}
        />
        <p className="text-sm text-text-muted">
          Sur chaque document, <UI>Champs à afficher</UI> te permet de cocher ce que tu veux montrer (téléphone,
          email, âge, ville...), puis <UI>Télécharger le PDF</UI> ou <UI>Imprimer</UI>.
        </p>
        <p className="text-sm text-text-muted">
          Mise en page des trombis (Bookings, Casting, covoiturage, liens de partage) : <strong className="text-text">24 profils par feuille</strong>,
          8 par ligne. Un groupe (rôle, fonction, cachet…) commence sur une nouvelle rangée ; s&apos;il ne tient pas
          en entier, il continue sur la feuille suivante et son titre est répété avec « (suite) ». Plus tu coches de
          champs à afficher, plus la photo rétrécit pour garder 24 profils ; avec tous les champs et un tri, la feuille
          passe à 16. Les trombis HMC restent à 16 par feuille.
        </p>
        <p className="text-sm text-text-muted">
          <strong className="text-text">Compteurs du trombi.</strong> Dès que tu choisis un tri (<UI>Trier par :</UI>{" "}
          fonction, cachet, genre, âge, heure), le titre de chaque groupe porte son nombre de personnes : « Barman (1) »,
          « Femme (12) », « Homme (4) ». Le nombre compte le groupe entier, même s&apos;il continue sur la feuille
          suivante. Au-dessus des feuilles, à l&apos;écran, une ligne rappelle le total et chaque groupe. Le trombi HMC et
          le trombi des liens de partage portent aussi le nombre de chaque groupe ; sur le trombi HMC, un couple sort côte
          à côte avec <UI>👫 avec Prénom NOM</UI>.
        </p>
        <p className="text-sm text-text-muted">
          <strong className="text-text">Trois garde-fous dans une journée.</strong> En tête de journée, une pastille
          compte <UI>👥 12 femmes · 19 hommes</UI> parmi celles et ceux qui viennent. Une carte porte{" "}
          <UI>⚠️ Aussi sur [projet] ce jour-là</UI> quand la personne est bookée le même jour sur un autre de tes
          projets (un projet que tu ne vois pas n&apos;est jamais nommé). Et avant d&apos;envoyer les convocations, la
          fenêtre te dit ce qui manque, avec les noms : <UI>⚠️ À vérifier avant d&apos;envoyer</UI> — sans heure de
          convocation, sans email, dont le dernier mail est revenu, ou annulé·e / désisté·e. Tu peux corriger ou envoyer
          quand même.
        </p>
        <p className="text-sm text-text-muted">
          <strong className="text-text">Dernier échange et mail revenu.</strong> Dans Bookings et dans le Casting, chaque
          carte dit le dernier échange sur le projet : <UI>✉️ Éléa lui a écrit il y a 2 jours</UI>,{" "}
          <UI>📱 Loïc lui a envoyé un texto hier</UI> ou <UI>💬 A répondu il y a 3 h</UI>, pour ne pas écrire deux fois à
          la même personne. Et quand un mail n&apos;a pas pu être remis, la carte et la fiche le disent :{" "}
          <UI>⚠️ Mail revenu le 30/12 : adresse introuvable</UI> (ou <UI>sa boîte est pleine</UI>,{" "}
          <UI>sa messagerie l&apos;a refusé</UI>). La personne n&apos;a rien reçu : corrige l&apos;adresse sur sa fiche,
          l&apos;alerte s&apos;en va toute seule, ou écris-lui par texto. Si l&apos;adresse remarche, clique sur{" "}
          <UI>C&apos;est réglé</UI> dans la fiche.
        </p>
        <p className="text-sm text-text-muted">
          <strong className="text-text">Moins de 16 ans.</strong> Avant ses 16 ans, un·e mineur·e ne peut être
          embauché·e qu&apos;avec l&apos;autorisation de la DRIEETS ; à partir du jour de ses 16 ans, plus besoin. Le
          site le rappelle partout où on peut se tromper : sur la fiche (<UI>⚠️ Moins de 16 ans : embauche sans DRIEETS à
          partir du 12/02/2027</UI>), sur les cartes et les lignes de la Base Profils (<UI>⚠️ Moins de 16 ans
          jusqu&apos;au 11/02/2027</UI>), au moment d&apos;ajouter des dates (la fenêtre nomme la personne et les dates qui
          tombent avant ses 16 ans), en tête d&apos;une journée de Bookings et sur sa carte (<UI>⚠️ Moins de 16 ans ce
          jour-là</UI>), et dans <UI>⚠️ À vérifier avant d&apos;envoyer</UI> les convocations. La fiche et la journée
          disent aussi où en est son dossier, projet par projet : <UI>⚠️ Aucun dossier DRIEETS ouvert</UI>,{" "}
          <UI>⚠️ Dossier pas complet</UI> ou <UI>✓ Dossier complet</UI>, puis la commission :{" "}
          <UI>⚠️ commission pas encore passée</UI>, et une fois qu&apos;elle est passée <UI>✓ avis favorable</UI> ou{" "}
          <UI>✕ avis défavorable</UI>. L&apos;avis se note dans <UI>Mineurs / DRIEETS</UI>, sur la ligne de
          l&apos;enfant, à partir du jour de la commission. Ce sont des avertissements : un·e mineur·e peut entrer dans
          une journée avant que son dossier soit complet, pour qu&apos;on sache où on en est, et sa convocation part
          aussi — la fenêtre d&apos;envoi rappelle alors où en est son dossier. Rien n&apos;est refusé : c&apos;est à toi
          de vérifier avant de convoquer. Sans date de naissance sur la fiche, le site ne peut rien dire.
        </p>
        <p className="text-sm text-text-muted">
          <strong className="text-text">Trois styles de cartes.</strong> Dans une journée, en vue{" "}
          <UI>🖼️ Trombinoscope</UI>, le choix <UI>Cartes :</UI> change la forme des cartes.{" "}
          <UI>Classiques</UI> : la carte habituelle. <UI>Portrait</UI> : la photo en grand, l&apos;heure posée sur la
          photo, le statut toujours au même endroit et les cases <UI>Booking</UI> / <UI>Convoc</UI> en bas.{" "}
          <UI>Visages</UI> : tout le monde sur un écran, huit par ligne — photo, nom, heure et fonction, statut écrit
          en toutes lettres et petits repères (« ✓ Bien reçu », « 👫 couple », « ⚠️ ailleurs ») ; pratique quand il y a
          du monde. En Visages, rien ne se modifie sur la carte : coche puis passe par la barre du bas. Une carte
          cochée prend un contour noir épais. Ton choix est retenu sur ton navigateur, chacun·e garde le sien.
        </p>
        <p className="text-sm text-text-muted">
          Photos des trombis et fiches : dans la journée, <UI>📷 Photos</UI> à côté d&apos;un nom permet de choisir
          jusqu&apos;à 3 photos dans l&apos;ordre (la 1 est la photo principale du trombi). Sans choix : photos de
          l&apos;essayage sur le projet, sinon les 3 premières de la candidature (portrait d&apos;abord), sinon celles
          du compte. Un nouvel essayage reprend la main sur un choix fait avant lui.{" "}
          <UI>📷 Aperçu des photos</UI>, dans l&apos;onglet Documents de la journée, montre d&apos;un coup les photos retenues pour
          toutes les personnes (la 1 sur le trombi, les 3 sur la fiche mensuration). <strong className="text-text">Glisse</strong> une photo
          de son profil, de sa candidature ou de l&apos;essayage sur une case pour l&apos;y mettre (elle remplace celle qui y est si les 3
          sont prises), glisse les cases pour les réordonner, ou glisse une photo retenue sur la zone du dessous pour la retirer.
          Sans souris : <UI>★ Photo du trombi</UI>, <UI>✕ Retirer</UI> et un clic sur <UI>＋</UI> font la même chose, et{" "}
          <UI>Revenir au choix par défaut</UI> annule. Les trombis et les fiches changent aussitôt.
        </p>
        <p className="text-sm text-text-muted">
          Trombis et fiches mensuration : la ligne <UI>Qui</UI> choisit qui sortir. Par défaut les{" "}
          <UI>Confirmé·es</UI> ; aussi <UI>Proposé·es</UI>, <UI>PER</UI> ou <UI>Tout le monde</UI> (sauf annulé·es
          et indisponibles).
        </p>
      </GuideChapter>

      <GuideChapter
        id="tenues"
        icon={Shirt}
        title="Propositions de tenues"
        audiences={["chef", "assistant"]}
        intro="Demander aux figurant·es des photos de leurs tenues pour une journée, avec un moodboard, et les faire valider par l'équipe costume sans compte."
      >
        <Steps
          items={[
            <>
              Dans une journée de Bookings, onglet <UI>🧥 Tenues</UI> : ajoute les images du <strong className="text-text">moodboard</strong>{" "}
              (<UI>Ce jour</UI> ou <UI>Tout le projet</UI>).
            </>,
            <>
              Coche les personnes (<UI>Choisir les personnes sans demande</UI> pour aller vite), règle le nombre de photos minimum et le
              message, puis <UI>Envoyer la demande</UI> : une fenêtre récapitule avant l&apos;envoi. Chacun·e reçoit un mail et un
              message dans son espace perso avec <strong className="text-text">son lien personnel</strong> (sans compte).
            </>,
            <>
              Sur ce lien, la personne voit le moodboard, dépose ses photos (15 au plus), lit les retours et peut vous écrire. Tu reçois
              une notification quand son minimum est atteint et quand elle écrit.
            </>,
            <>
              Crée le <UI>Lien de l&apos;équipe costume</UI> et envoie-le : l&apos;équipe costume voit toutes les journées, <UI>Valider</UI>{" "}
              une photo ou la mettre <UI>À revoir</UI> avec un commentaire que la personne lit, et lui écrire.
            </>,
          ]}
        />
        <Callout>
          Chaque fiche indique où en est la personne : <UI>En attente de photos</UI>, <UI>Incomplet</UI>, <UI>À regarder</UI>,{" "}
          <UI>⚠️ À revoir</UI> ou <UI>✅ Validé</UI> (minimum de photos validées atteint) ; les boutons du haut filtrent.{" "}
          <UI>Clore les dépôts</UI> bloque l&apos;ajout et le retrait de photos (tout reste visible). Renvoyer la demande à une personne
          déjà sollicitée garde son lien et ses photos. Une photo validée ne peut plus être retirée par la personne. Une personne
          annulée, désistée ou retirée de la journée garde sa fiche avec la mention <UI>⛔ Ne vient plus ce jour-là</UI> ; le bouton{" "}
          <UI>⛔ Ne viennent plus</UI> les regroupe. L&apos;équipe costume ne voit que les personnes confirmées, avec leur téléphone et
          leur email si le lien est réglé pour les montrer (page Partage). À l&apos;archivage du projet, les photos de tenues et le moodboard sont effacés définitivement et les liens ne s&apos;ouvrent plus.
        </Callout>
      </GuideChapter>

      <GuideChapter
        id="partage"
        icon={Share2}
        title="Partage"
        audiences={["chef", "assistant"]}
        intro="Des liens en lecture seule à envoyer à la production, au réal ou à l'équipe HMC — sans leur donner accès au reste de l'outil."
      >
        <Steps
          items={[
            <>
              La page <UI>Partage</UI> montre <strong className="text-text">tous les liens ouverts</strong>, projet par
              projet : à qui chacun s&apos;adresse, ce qu&apos;il montre et ne montre pas, qui l&apos;a ouvert. Une
              recherche et des boutons par type de lien filtrent la liste. Les liens encore ouverts sur un projet archivé
              sont signalés en haut.
            </>,
            <>
              Sur chaque lien : <UI>🔗 Copier le lien</UI>, <UI>👁️ Aperçu</UI>, <UI>⚙️ Régler et suivre</UI> (ce que
              montre le lien, qui l&apos;a vu, les commentaires, et <UI>🔄 Nouvelle adresse</UI> si le lien a trop
              circulé) et <UI>✂️ Couper le lien</UI>, qui demande confirmation : l&apos;adresse cesse aussitôt de
              fonctionner pour tout le monde.
            </>,
            <>
              <strong className="text-text">Lien costume</strong> (<UI>＋ Lien costume</UI> sur la carte du projet) : une
              seule adresse pour l&apos;équipe costume, sans compte, en trois onglets — <UI>📋 Booking</UI>,{" "}
              <UI>👚 Propositions de tenues</UI>, <UI>👗 Essayages</UI>. Couper ce lien ferme les trois d&apos;un coup.
            </>,
            <>
              L&apos;espace costume ne montre que les <strong className="text-text">personnes confirmées</strong> — jamais
              quelqu&apos;un en PER, proposé ou en attente — et il suit les bookings en direct jusqu&apos;au jour du
              tournage : rien à renvoyer quand la liste change.
            </>,
            <>
              <strong className="text-text">Silhouettes, doublures, figurant·es séparés.</strong> Dans <UI>📋 Booking</UI>,
              chaque catégorie a son bloc, avec son nombre de personnes et ses propres boutons{" "}
              <UI>⬇️ Trombi (PDF)</UI> et <UI>⬇️ Fiches mensuration (PDF)</UI> pour ne télécharger qu&apos;elle. Sur le
              trombi et les fiches, la rangée <UI>Catégorie</UI> fait le même tri ; dans le trombi complet, chaque
              catégorie commence sur sa propre page, son nom rappelé en haut. La catégorie vient du{" "}
              <strong className="text-text">cachet</strong> du booking : sans cachet, la personne est rangée avec les{" "}
              <UI>Figurant·es</UI>.
            </>,
            <>
              <strong className="text-text">La fiche d&apos;une seule personne</strong> : <UI>⬇️ Sa fiche mensuration</UI>{" "}
              sous chaque vignette du booking, ou <UI>⬇️ Télécharger cette fiche seule (PDF)</UI> au-dessus de chaque
              fiche. Le PDF porte son nom. Pareil sur un lien Documents.
            </>,
            <>
              <strong className="text-text">Qui ne vient plus</strong> : une personne confirmée puis annulée, désistée
              (indisponible) ou retirée de la journée disparaît du trombi et des fiches, mais reste nommée dans le bloc{" "}
              <UI>⛔ Ne viennent plus — ne plus contacter</UI> sous la journée, avec la date du changement. Sa
              proposition de tenues garde la même mention, sans téléphone, sans email et sans case pour lui écrire. Si
              tu la rebookes et qu&apos;elle est reconfirmée, la mention disparaît.
            </>,
            <>
              <strong className="text-text">Aperçu du booking</strong> : un lien Documents ou costume s&apos;ouvre sur
              le booking de la prochaine journée de tournage — les journées en boutons, et pour la journée choisie les
              personnes confirmées avec leur photo, leur heure de convocation et leurs tailles principales, rangées par
              cachet puis par fonction. <UI>⬇️ Télécharger le trombi (PDF)</UI> et{" "}
              <UI>⬇️ Télécharger les fiches mensuration (PDF)</UI> lancent le téléchargement directement ;{" "}
              <UI>🖼️ Voir le trombi</UI> et <UI>📏 Voir les fiches mensuration</UI> les ouvrent à l&apos;écran.
            </>,
            <>
              <strong className="text-text">Trombis et fiches en onglets</strong> : sur un lien Documents ou costume, on
              passe d&apos;une journée à l&apos;autre et du trombi aux fiches mensuration par des boutons en haut de la
              page, sans changer de fenêtre. L&apos;ordre est toujours le même : silhouettes, doublures, puis les
              figurant·es groupé·es par fonction (tous les passants, puis tous les clients de bar…), par ordre
              alphabétique dans chaque groupe.
            </>,
            <>
              Choisis si le lien montre les <strong className="text-text">coordonnées</strong>{" "}
              (téléphone/email) — désactivé par défaut.
            </>,
            <>
              La personne qui reçoit le lien peut basculer les documents en{" "}
              <strong className="text-text">anglais</strong> via le bouton FR/EN — pratique pour une prod
              internationale.
            </>,
            <>
              Une fois le lien créé, <UI>Aperçu</UI> l&apos;ouvre tel quel dans un nouvel onglet — pour
              vérifier exactement ce que costume, HMC ou régie verront avant de leur envoyer (sans compter de visite).
            </>,
            <>
              <strong className="text-text">Qui a vu, qui est en ligne, commentaires</strong> : à l&apos;ouverture
              d&apos;un lien (réal du casting, documents, essayages, journée, validation MES), la personne donne son prénom
              et son rôle, une seule fois sur son appareil (sur le lien réal du casting, seulement au moment
              d&apos;écrire un commentaire). Tout est traduit avec le bouton FR/EN, lien de validation MES compris. Sous chaque lien, tu vois qui l&apos;a ouvert, qui est en
              ligne (point vert), et le fil de commentaires laissés avec le bouton <UI>💬 Commentaires</UI>, auquel tu peux
              répondre. Chaque commentaire arrive aussi dans la cloche (filtre « Liens partagés »).
            </>,
            <>
              <strong className="text-text">Régler ce que montre un lien</strong> (page Partage, bouton{" "}
              <UI>⚙️ Régler et suivre</UI> ; lien Essayages, aussi en bas de la page Essayages) : des cases s&apos;appliquent
              tout de suite, comme sur le lien réal. <UI>Téléphone et email</UI>, <UI>Âge</UI>, <UI>Ville</UI>, les{" "}
              <UI>autres dates</UI> où la personne est confirmée sur ce projet, et pour les essayages les <UI>Notes</UI>.
              Sur le lien costume et le lien des propositions de tenues, <UI>Téléphone et email</UI> affiche aussi le
              contact de chaque personne sur sa proposition de tenues, pour la joindre vite. Ce qui est
              décoché n&apos;est plus affiché ni proposé au visiteur. Le nom, les photos et les mensurations restent
              toujours. Un lien ne montre jamais les bookings d&apos;une personne sur un autre projet.
            </>,
            <>
              <strong className="text-text">Commentaires par profil</strong> : case cochée, chaque fiche mensuration du
              lien a son bouton <UI>💬 Commentaires sur ce profil</UI>. Le visiteur y écrit un mot sur cette personne
              précise ; tu le reçois dans la cloche et tu le retrouves dans le suivi du lien, avec le nom du profil.
              Ces commentaires ne sont jamais imprimés.
            </>,
          ]}
        />
      </GuideChapter>

      <GuideChapter
        id="mineurs"
        icon={Share2}
        title="Mineurs / DRIEETS"
        audiences={["chef", "assistant"]}
        intro="Les dossiers des enfants d'un projet : les documents demandés, le lien de dépôt des parents, le lien de la production. Un enfant ne peut être booké qu'une fois son dossier complet."
      >
        <Steps
          items={[
            <>
              Ouvre un projet, puis la tuile <UI>Mineurs</UI>. Dans <UI>⚙️ Réglages du projet</UI>, indique la{" "}
              <strong className="text-text">période de tournage</strong> et choisis la{" "}
              <strong className="text-text">commission DRIEETS</strong> dans le calendrier officiel : le site rappelle la
              date limite de dépôt du dossier. Ces dates valent pour tous les enfants du projet.
            </>,
            <>
              <strong className="text-text">Documents à fournir</strong> : coche les pièces demandées (livret de famille,
              certificat de scolarité, avis médical…) ou ajoute la tienne. Elles concernent les moins de 16 ans ; de 16 à
              17 ans, seule l&apos;autorisation parentale est demandée. Les modèles officiels de la DRIEETS sont en lien
              juste dessous.
            </>,
            <>
              <strong className="text-text">Enfants du projet</strong> : chaque carte dit en mots où en est le dossier
              (ce qu&apos;il manque, combien de documents reçus, l&apos;état du lien des parents) et rappelle le{" "}
              <strong className="text-text">temps de tournage autorisé</strong> pour son âge. <UI>＋ Ajouter un enfant</UI>{" "}
              prend un profil mineur de la base ; <UI>＋ Créer un enfant qui n&apos;est pas dans la base</UI> crée sa
              fiche, ses représentants légaux et son dossier d&apos;un coup.
            </>,
            <>
              Dans le dossier ouvert, <UI>✉️ Envoyer aux parents</UI> (avec confirmation) écrit aux deux représentants
              légaux : le lien de dépôt, la liste des documents, l&apos;explication sur le numéro de sécurité sociale de
              l&apos;enfant avec la fiche jointe, et un avertissement sur la date d&apos;expiration. Le lien dure{" "}
              <strong className="text-text">7 jours</strong> ; <UI>⏳ Allonger de 7 jours</UI> le prolonge sans changer
              d&apos;adresse, <UI>✂️ Couper les liens</UI> l&apos;arrête.
            </>,
            <>
              Les parents déposent chaque document dans sa case, en plusieurs fois s&apos;ils veulent, et téléchargent
              l&apos;<strong className="text-text">autorisation parentale pré-remplie</strong> : une seule feuille,
              signée par les deux représentants (et par l&apos;enfant de plus de 13 ans). De ton côté, chaque pièce
              reçue se <strong className="text-text">valide ou se refuse</strong> dans le dossier.
            </>,
            <>
              <UI>🎬 Lien pour la production</UI> : un seul lien pour tout le projet, sans compte. La production voit
              tous les enfants, l&apos;état de chaque pièce, télécharge les documents et peut déposer une pièce
              manquante. Elle ne valide rien et ne voit pas les coordonnées des parents. Créer un nouveau lien coupe
              l&apos;ancien ; l&apos;adresse ne s&apos;affiche qu&apos;une fois, copie-la tout de suite.
            </>,
            <>
              Dans <UI>Bookings</UI>, la carte d&apos;un·e mineur·e rappelle son temps de tournage autorisé. Tu
              peux l&apos;ajouter à une journée avant que son dossier soit complet : la journée, sa carte et sa fiche
              disent ce qui manque (dossier, commission, avis), et la fenêtre d&apos;envoi des convocations le rappelle.
              Rien n&apos;est refusé : vérifie avant de convoquer.
            </>,
          ]}
        />
        <Callout tone="yellow">
          Les durées affichées sont celles du guide de la commission : elles sont indicatives, la commission décide au
          cas par cas. Le site ne connaît pas les vacances scolaires : il affiche les deux durées.
        </Callout>
      </GuideChapter>

      <GuideChapter
        id="messagerie"
        icon={MessageCircle}
        title="Messagerie"
        audiences={["tous"]}
        intro="Chaque fiche de profil a son propre fil de discussion, visible uniquement par les chef·fes concerné·es par ses projets en cours."
      >
        <Steps
          items={[
            <>
              Écris un message depuis la fiche en choisissant une{" "}
              <strong className="text-text">catégorie</strong> (Booking, Convocations, Covoiturage, Essayage, HMC,
              Casting, Libre, Espace perso), ou utilise un <strong className="text-text">modèle</strong> pré-rempli.
            </>,
            <>Coche <strong className="text-text">Notifier par email</strong> pour que le message parte aussi par mail.</>,
            <>
              Côté profil, l&apos;espace ne sert qu&apos;à consulter et cocher <UI>BIEN REÇU</UI> — pour
              répondre, c&apos;est par email, pas depuis l&apos;appli. Ses messages y sont rangés par projet puis par
              catégorie, tout replié sauf ce qui reste à cocher (pastille « à cocher »). À l&apos;archivage d&apos;un
              projet, tous ses messages sont effacés définitivement (espace perso, historique des fiches et onglet{" "}
              <UI>💬 Messages</UI>).
            </>,
          ]}
        />
      </GuideChapter>

      <GuideChapter
        id="equipe"
        icon={UsersRound}
        title="Équipe & boîte mail"
        audiences={["chef"]}
        intro="Pour inviter du monde et faire en sorte que tes emails partent bien depuis ta propre adresse."
      >
        <div>
          <p className="mb-2 text-sm font-semibold">Inviter un·e assistant·e</p>
          <Steps
            items={[
              <>
                Va dans Équipe → <UI>＋ Inviter un·e assistant·e</UI> : choisis le projet concerné et l&apos;email de la
                personne.
              </>,
              "Il·elle reçoit une invitation par email pour créer son compte — son accès reste limité aux projets où iel est invité·e.",
              <>
                Chaque personne a sa carte : sa photo, si elle est en ligne, les projets où elle est invitée. Le bouton{" "}
                <UI>Régler les sections</UI> ouvre une fenêtre où tu décoches ce qu&apos;elle ne doit pas voir
                (Bookings, Casting…) ; tout coché, l&apos;accès reste complet.
              </>,
              <>
                <UI>Retirer l&apos;accès</UI>, sur la ligne d&apos;un projet, demande une confirmation avant de retirer.
              </>,
            ]}
          />
        </div>
        <div>
          <p className="mb-2 text-sm font-semibold">Configurer ta boîte Gmail</p>
          <Steps
            items={[
              <>
                Toujours dans Équipe, en bas : <UI>✉️ Réglages des mails</UI> → <UI>Ta boîte d&apos;envoi Gmail</UI> →{" "}
                <UI>Régler ma boîte</UI>. La tuile indique si la boîte est déjà réglée. Les textes des mails
                automatiques se règlent à côté (<UI>Personnaliser</UI>).
              </>,
              "Crée un mot de passe d'application sur ton compte Google (guide affiché dans la fenêtre), puis colle-le avec ton adresse.",
              <>
                Clique <UI>Tester la boîte d&apos;envoi</UI> : si Gmail refuse (mot de passe faux ou révoqué, par
                exemple après un changement du mot de passe Google), le message l&apos;indique — recrée alors un mot
                de passe d&apos;application. Le même bouton existe dans les réglages d&apos;un projet qui a sa propre
                boîte.
              </>,
            ]}
          />
        </div>
        <div>
          <p className="mb-2 text-sm font-semibold">Textos en masse (depuis ton numéro)</p>
          <Steps
            items={[
              <>
                Dans <UI>Mon compte</UI> (chaque membre, assistant·es compris), section <UI>📱 Textos en masse</UI> : installe le{" "}
                <strong className="text-text">raccourci iPhone</strong> (un fichier à ajouter dans l&apos;app
                Raccourcis) et/ou le <strong className="text-text">relais Mac</strong> (une commande à coller dans le
                Terminal du Mac). Le bouton « Texto d&apos;essai à mon numéro » vérifie que tout marche.
              </>,
              <>
                Ensuite, dans un message de journée (convocation, message libre) ou de casting :{" "}
                <UI>📱 En textos</UI> → <UI>Depuis mon iPhone</UI> (site ouvert sur l&apos;iPhone) ou{" "}
                <UI>Depuis mon Mac</UI> (le Mac allumé les envoie un par un, toutes les 8 à 15 secondes, avec Messages).
                Chaque texto part en <strong className="text-text">SMS</strong> par ton iPhone (Transfert de SMS) : un
                SMS arrive sur n&apos;importe quel téléphone. Le relais n&apos;utilise plus iMessage, qui peut afficher
                « Distribué » alors que la personne n&apos;a rien reçu (message arrivé sur un ancien iPhone ou un iPad encore
                lié à son numéro). <strong className="text-text">Si tous les SMS du Mac passent en « Non distribué »</strong>,
                c&apos;est le Transfert de SMS qui a lâché : sur l&apos;iPhone, <UI>Réglages → Messages → Transfert de SMS</UI>,
                désactive puis réactive ton Mac. Avec l&apos;<UI>Accès complet au disque</UI> (voir ci-dessous), chaque SMS est
                vérifié. Un SMS{" "}
                « Non distribué » n&apos;est <strong className="text-text">jamais renvoyé tout seul</strong> : c&apos;est
                parfois le Mac qui se trompe (l&apos;iPhone répond trop tard alors que le SMS est parti) et un renvoi
                enverrait le texto en double. Il est signalé <UI>À vérifier</UI> : ouvre la conversation sur ton iPhone,
                et renvoie seulement si le message n&apos;y apparaît pas. Un échec, ou un SMS bloqué « en cours » plus de
                3 min (Transfert de SMS de l&apos;iPhone à vérifier), compte dans les échecs de Mon compte → Textos.
                <strong className="text-text"> Remise à zéro :</strong> après un envoi en masse (8 textos ou plus), quand la file est
                vide, le relais ferme Messages, redémarre le service iMessage du Mac et rouvre Messages, pour que la vague suivante
                parte d&apos;un état propre (une grosse vague peut faire « Non distribué » même à la main). Les réglages se changent en
                une ligne dans le fichier <UI>config</UI> du relais : <UI>SEUIL_MASSE=8</UI> (0 = jamais),{" "}
                <UI>REMISE_IMAGENT=0</UI> pour ne fermer / rouvrir que Messages. Pour s&apos;arrêter tout de suite en cas d&apos;erreur
                dans un message, <UI>Vider la file</UI> annule les textos pas encore partis (un seul texto est en cours à la fois).
                <strong className="text-text"> Pause automatique :</strong> après 3 envois de suite en échec, le relais
                comprend que Messages ne répond plus (compte iMessage déconnecté, Transfert de SMS de l&apos;iPhone en
                panne…). Il arrête de puiser dans la file, l&apos;affiche en rouge dans Équipe → Textos (depuis quand, et
                pourquoi), puis réessaie avec un seul texto toutes les 15 minutes et reprend tout seul dès que ça marche.
                Les textos qui attendent restent en file ; ceux qui avaient échoué avant la pause sont à renvoyer.
                Chaque texto est personnalisé ; les réponses arrivent dans ta messagerie habituelle. La fenêtre
                reprend toujours ton <strong className="text-text">dernier message envoyé</strong> (journée, rôle de
                casting, candidatures), sur tous tes appareils : plus besoin de le retaper.
              </>,
              <>
                <strong className="text-text">📇 Ajouter à mes contacts.</strong> Le relais Mac range aussi des profils dans
                l&apos;app <UI>Contacts</UI> du Mac, puis sur ton iPhone par iCloud (si Contacts est synchronisé avec iCloud).
                Le bouton est partout où l&apos;on choisit des profils : la fiche d&apos;un profil et son aperçu{" "}
                <UI>👁️</UI>, la sélection de la Base Profils (liste, trombi, carte), des Candidatures, d&apos;un rôle du
                Casting, d&apos;une journée de Présentiel, et Bookings → Documents (tout le monde, ou les confirmé·es du jour). Une fenêtre dit combien de personnes et dans
                quel groupe avant de confirmer. Chaque projet a son groupe (<UI>Booking Extras · nom du projet</UI>, nom de code
                pour un projet confidentiel) ; depuis une fiche ou la Base Profils, hors projet, c&apos;est le groupe{" "}
                <UI>Booking Extras</UI>. Une personne déjà dans tes contacts (même numéro, quel que soit son format,
                sinon même email) est <strong className="text-text">mise à jour, jamais en double</strong> : son nom n&apos;est
                pas changé, le téléphone ou l&apos;email manquant est ajouté, et le rôle ou la journée s&apos;ajoute en note.
                Les contacts sont rangés dans la minute si le Mac est allumé, sinon dès qu&apos;il l&apos;est. Un relais installé
                avant le 09/12/2026 doit être réinstallé une fois (nouvelle commande dans Mon compte → Textos). La première
                fois, macOS demande d&apos;autoriser <UI>bash</UI> à contrôler Contacts : clique OK (sinon : Réglages Système →
                Confidentialité et sécurité → Automatisation → bash → coche Contacts). Les vCards à télécharger restent
                disponibles.
              </>,
              <>
                <strong className="text-text">Réponses texto sur le site.</strong> Le relais Mac peut aussi remonter
                les réponses reçues dans Messages (onglet Messages de la journée, fiche du profil), seulement quand tu
                cliques sur <UI>📱 Relever les textos</UI> dans Bookings : compte une à deux minutes. Chacun·e relève les
                réponses aux textos partis de son propre numéro. Une seule fois :
                Réglages Système → Confidentialité et sécurité → <UI>Accès complet au disque</UI> → + → Cmd+Maj+G →{" "}
                <code>/bin/bash</code>, et l&apos;activer. Seules les réponses à un texto envoyé depuis l&apos;appli
                (ces 30 derniers jours) sont remontées, et seulement celles reçues après cet envoi : un échange perso avec
                quelqu&apos;un de booké, ou avec un membre de l&apos;équipe, ne remonte jamais. L&apos;état s&apos;affiche
                dans Mon compte → Textos.
              </>,
            ]}
          />
        </div>
        <Callout tone="yellow">
          <strong className="text-text">Obligatoire si tu n&apos;es pas le compte principal.</strong> Sans
          boîte configurée, l&apos;envoi de tout message (convocations, casting, espace perso...) est bloqué —
          c&apos;est voulu, pour qu&apos;aucun message ne parte jamais depuis l&apos;adresse d&apos;un·e autre
          chef·fe.
        </Callout>
        <Callout>
          <strong className="text-text">Mails automatiques.</strong> Toujours dans Équipe, section{" "}
          <UI>Mails automatiques</UI> : calibre le texte d&apos;activation de l&apos;espace perso et de renvoi du
          lien de connexion, ou laisse vide pour garder le texte par défaut. Ces mails (activation de l&apos;espace perso,
          lien de connexion, lien <UI>Crée ton compte</UI>) partent toujours de l&apos;adresse de support du site, pas de ta
          boîte Gmail : tes messages aux candidat·es (convocations, casting…) continuent de partir de la tienne.
        </Callout>
      </GuideChapter>

      <GuideChapter
        id="autres"
        icon={Settings}
        title="Modèles, Barème, RGPD"
        audiences={["chef", "assistant"]}
        intro="Trois sections d'appoint, moins utilisées au quotidien mais bonnes à connaître."
      >
        <MiniGrid
          items={[
            { title: "Modèles", body: "Enregistre des messages type (convocation, relance...) réutilisables partout où tu envoies un message. « ＋ Nouveau modèle » et « ✎ Modifier » ouvrent une fenêtre ; la recherche filtre tout de suite par nom, sujet ou mot du message ; un message long est replié (« Voir tout le message ») ; « Supprimer » demande une confirmation. Ils restent propres à ton équipe : les autres cheffes ne les voient pas. Les modèles ⭐ prêts à l'emploi (proposition, convocation, relance, casting…) sont communs à tout le monde : copie-les dans tes modèles pour les personnaliser. Tu peux joindre à un modèle des PDF ou des photos (moodboard costumes, plan d'accès…), 5 au maximum : ils partent avec le message, joints aux mails, en lien pour les textos et dans l'espace de la personne. La convocation d'une journée a ses propres fichiers (« ⚙ Calibrer la convocation » dans Bookings). Les fichiers sont supprimés automatiquement 3 semaines après le dernier envoi : il faudra les rajouter ensuite." },
            { title: "Barème", body: "Référence des cachets et majorations ACFDA appliqués automatiquement selon la convention du projet." },
            { title: "RGPD", body: "Outils d'anonymisation pour les profils qui demandent la suppression de leurs données." },
          ]}
        />
      </GuideChapter>

      <p className="text-center text-xs text-text-muted">
        Une question, un écran qui ne correspond plus à ce guide ?{" "}
        <Link href="/equipe" className="text-coral hover:underline">
          Préviens ton·ta chef·fe de casting
        </Link>{" "}
        — ce guide est mis à jour à chaque nouvelle fonctionnalité livrée.
      </p>
    </div>
  );
}
