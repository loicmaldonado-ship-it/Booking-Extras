// Logo Booking Extras (version Canva « logo 2 ») : un clap avec trois profils
// cochés, et le nom en capitales espacées. Les images sont les dessins
// d'origine, détourés sans aucune retouche (typo comprise) :
//   public/logo/clap.png  — l'icône
//   public/logo/nom.png   — « BOOKING EXTRAS »
// LogoMark sert aux images générées côté serveur (affiche), qui n'ont pas
// accès aux fichiers publics : le clap y est embarqué en data URI.
import { LOGO_CLAP_DATA_URI, LOGO_CLAP_RATIO } from "@/lib/logo-clap-data";

const CLAP_RATIO = 343 / 360; // largeur / hauteur de clap.png
const NOM_RATIO = 720 / 56; // largeur / hauteur de nom.png

export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- aussi rendu via Satori (next/og), pas seulement le DOM
    <img src={LOGO_CLAP_DATA_URI} width={Math.round(size * LOGO_CLAP_RATIO)} height={size} alt="" />
  );
}

export function Logo({
  iconSize = 40,
  showText = true,
  vertical = false,
  hideTextOnMobile = false,
}: {
  // Hauteur du clap en pixels : le nom est dimensionné pour rester lisible.
  iconSize?: number;
  showText?: boolean;
  // Clap au-dessus du nom (pages de connexion) au lieu de côte à côte.
  vertical?: boolean;
  // Cache le nom sous 640px (bandeau déjà chargé sur mobile) : le clap suffit.
  hideTextOnMobile?: boolean;
}) {
  const hauteurClap = vertical ? Math.round(iconSize * 1.5) : iconSize;
  // Cap-height du nom ≈ 0,3 × hauteur du clap : lisible dès 36 px de clap.
  const largeurNom = Math.round(iconSize * (vertical ? 4.6 : 4.8));
  return (
    // « logo-clap » : le clap claque au survol du lien qui porte le logo (globals.css).
    <span className={`logo-clap inline-flex items-center ${vertical ? "flex-col gap-3" : "gap-3"}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- logo statique, déjà dimensionné */}
      <img src="/logo/clap.png" alt="" height={hauteurClap} width={Math.round(hauteurClap * CLAP_RATIO)} style={{ height: hauteurClap, width: "auto" }} />
      {showText && (
        // eslint-disable-next-line @next/next/no-img-element -- logo statique, déjà dimensionné
        <img
          src="/logo/nom.png"
          alt="Booking Extras"
          width={largeurNom}
          height={Math.round(largeurNom / NOM_RATIO)}
          className={hideTextOnMobile ? "hidden sm:block" : undefined}
          style={{ width: largeurNom, height: "auto" }}
        />
      )}
    </span>
  );
}
