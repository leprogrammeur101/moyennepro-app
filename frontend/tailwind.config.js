/** @type {import('tailwindcss').Config} */
// Palette « craie et émeraude » — jetons sémantiques :
//   craie    = fond de page        carte    = surface des cartes et des fenêtres
//   encre    = texte principal     emeraude = couleur d'action et d'accent
//   orange / jaune = accents vifs (statistiques, médaille du logo)
module.exports = {
  content: ["./src/pages/**/*.{js,ts,jsx,tsx}", "./src/components/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        craie: "#FBF8F1",
        carte: "#FFFFFF",
        encre: "#1B2B4B",
        emeraude: "#0B7F58",
        "emeraude-fonce": "#096946",
        orange: "#FF7A1A",
        jaune: "#FFC21A",
      },
      fontFamily: {
        display: ['"Outfit"', "ui-sans-serif", "system-ui", "sans-serif"],
        landing: ['"Outfit"', "ui-sans-serif", "system-ui", "sans-serif"],
        sans: ['"Outfit"', "ui-sans-serif", "system-ui", "sans-serif"],
        "landing-sans": ['"Outfit"', "ui-sans-serif", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
