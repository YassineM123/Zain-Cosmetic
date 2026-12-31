// Journal articles. Shared by the storefront (src/main.jsx) and the SEO build (seo/prerender.js).
// Slugs become file names at build time: lowercase letters, digits and hyphens only.
// `summary` is the text Google shows (160 characters at most); `published` feeds the sitemap.
const A = "/assets/";

export const articles = [
  {
    slug: "choisir-son-parfum-familles-olfactives",
    title: "Comment choisir son parfum : les 6 familles olfactives",
    date: "31 décembre 2026", published: "2026-12-31", image: A + "blog-floral.jpg",
    summary: "Floral, gourmand, fruité, oriental, musqué ou frais : repérez la famille olfactive qui vous correspond avant de choisir votre parfum.",
    lead: "Devant une longue liste de parfums, le plus simple est de commencer par la famille olfactive : elle résume en un mot l’ambiance générale d’une fragrance.",
    sections: [
      { heading: "Les six familles de notre boutique", list: [
        "Floral : rose, jasmin, fleur d’oranger. Lumineux et facile à porter tous les jours.",
        "Gourmand et vanillé : vanille, caramel, praline. Chaleureux et enveloppant, très apprécié le soir et en hiver.",
        "Fruité : agrumes, fruits rouges, pêche. Pétillant et joyeux, idéal en journée.",
        "Oriental et boisé : ambre, oud, santal, patchouli. Profond et élégant, avec une belle présence.",
        "Musqué et poudré : muscs blancs, iris. Doux, propre et discret, comme une seconde peau.",
        "Frais et aromatique : lavande, menthe, notes marines. Net et dynamique, parfait par temps chaud.",
      ] },
      { heading: "Partez de ce que vous aimez déjà", text: [
        "Pensez aux odeurs qui vous plaisent au quotidien : un gâteau à la vanille, un bouquet de jasmin, une orange que l’on épluche, du bois de cèdre. Elles indiquent presque toujours la famille vers laquelle vous reviendrez.",
        "Si vous portez déjà un parfum que vous aimez, cherchez sa famille : les fragrances voisines ont de bonnes chances de vous plaire aussi.",
      ] },
      { heading: "Tenez compte du moment", text: [
        "Un même parfum ne se porte pas de la même façon au bureau, à un mariage ou en plein mois d’août. Beaucoup de personnes gardent deux fragrances : une fraîche pour la journée, une plus chaude pour le soir.",
      ] },
      { heading: "Notre conseil", text: [
        "Dans la boutique, chaque catégorie correspond à une famille : comparez d’abord les parfums d’une même famille, puis affinez selon votre budget avec l’assistant beauté.",
      ] },
    ],
    quote: "Le bon parfum est celui que vous avez envie de remettre le lendemain.",
  },
  {
    slug: "notes-de-tete-coeur-fond-pyramide-olfactive",
    title: "Notes de tête, de cœur et de fond : comprendre la pyramide olfactive",
    date: "31 décembre 2026", published: "2026-12-31", image: A + "hero-zain.jpg",
    summary: "Un parfum évolue pendant des heures. Notes de tête, de cœur et de fond : comment lire une pyramide olfactive avant d’acheter.",
    lead: "Un parfum ne sent pas la même chose à la première minute et trois heures plus tard. Cette évolution se décrit en trois étages : c’est la pyramide olfactive.",
    sections: [
      { heading: "Les notes de tête : la première impression", text: [
        "Ce sont les notes que l’on perçoit dès la vaporisation : agrumes, fruits, notes aromatiques. Légères et volatiles, elles s’estompent généralement en quelques minutes.",
      ] },
      { heading: "Les notes de cœur : le caractère", text: [
        "Elles apparaissent quand les notes de tête s’effacent et donnent au parfum son identité : fleurs, épices, fruits plus ronds. C’est ce que l’on sent pendant la plus grande partie de la journée.",
      ] },
      { heading: "Les notes de fond : le sillage", text: [
        "Bois, vanille, ambre, muscs : ces notes plus lourdes se révèlent en dernier et restent le plus longtemps sur la peau et les vêtements. Ce sont elles que l’on retrouve sur une écharpe le lendemain.",
      ] },
      { heading: "Comment s’en servir pour choisir", list: [
        "Ne jugez pas un parfum sur ses dix premières secondes : attendez que le cœur s’installe.",
        "Si vous cherchez de la tenue, regardez surtout les notes de fond.",
        "Deux parfums aux notes de tête proches peuvent finir très différemment : comparez les trois étages.",
      ] },
    ],
    quote: "Un parfum se juge au bout d’une heure, pas au bout d’une seconde.",
  },
  {
    slug: "faire-tenir-son-parfum-plus-longtemps",
    title: "Faire tenir son parfum plus longtemps : 7 gestes simples",
    date: "31 décembre 2026", published: "2026-12-31", image: A + "story-zain.jpg",
    summary: "Peau hydratée, points de pulsation, vêtements, conservation : sept gestes simples pour que votre parfum tienne plus longtemps.",
    lead: "La tenue d’un parfum dépend de sa composition, mais aussi beaucoup de la façon dont on l’applique et dont on le conserve.",
    sections: [
      { heading: "Sept gestes qui font la différence", list: [
        "Appliquez-le sur une peau propre et hydratée : une peau sèche retient moins bien le parfum. Une crème sans odeur suffit.",
        "Visez les points de pulsation : poignets, creux du cou, derrière les oreilles, pli du coude.",
        "Ne frottez pas vos poignets l’un contre l’autre : laissez le parfum sécher naturellement.",
        "Vaporisez à une quinzaine de centimètres pour répartir le parfum au lieu de le concentrer en un seul point.",
        "Parfumez aussi un vêtement ou un foulard, à distance et après un essai sur une zone discrète : les tissus délicats peuvent se tacher.",
        "Un léger voile sur la brosse à cheveux prolonge le sillage. N’en abusez pas : l’alcool peut dessécher les cheveux.",
        "Gardez un petit format dans votre sac pour une retouche en fin de journée.",
      ] },
      { heading: "Bien conserver son flacon", text: [
        "La chaleur, la lumière et l’humidité abîment un parfum. Rangez le flacon fermé, dans sa boîte ou dans un placard, loin d’une fenêtre. Évitez la salle de bain, et la voiture en été.",
      ] },
      { heading: "Ce qui influence aussi la tenue", text: [
        "Les notes boisées, ambrées et vanillées restent généralement plus longtemps que les agrumes et les notes fraîches.",
        "Par forte chaleur, un parfum se diffuse davantage mais s’évapore aussi plus vite : mieux vaut une application légère, renouvelée dans la journée.",
      ] },
    ],
    quote: "Mieux vaut deux vaporisations bien placées que dix au hasard.",
  },
  {
    slug: "parfum-inspire-definition",
    title: "Parfum inspiré : ce que c’est, et ce que ce n’est pas",
    date: "31 décembre 2026", published: "2026-12-31", image: A + "blog-woody.jpg",
    summary: "Nos parfums s’inspirent de l’univers olfactif de grandes fragrances, sans en être des copies ni des produits de ces marques. Explications.",
    lead: "Nos parfums portent la mention « Inspiré de ». Voici, simplement, ce que cela veut dire.",
    sections: [
      { heading: "Une inspiration, pas une copie", text: [
        "Un parfum inspiré reprend la direction olfactive d’une fragrance connue (sa famille, ses notes principales, son ambiance) dans une création vendue sous notre propre nom. Ce n’est ni le parfum d’origine ni une contrefaçon : le flacon, le nom et la marque sont les nôtres.",
      ] },
      { heading: "Ce que nous ne prétendons pas", list: [
        "Nos parfums ne sont ni fabriqués, ni distribués, ni approuvés par les marques citées.",
        "Le nom de ces marques sert uniquement à indiquer l’inspiration olfactive.",
        "La tenue et l’évolution sur la peau peuvent différer de celles du parfum d’origine.",
      ] },
      { heading: "Pourquoi choisir un parfum inspiré", text: [
        "Pour retrouver un style de fragrance que l’on aime à un prix accessible, pour essayer une famille olfactive avant d’investir, ou pour varier les parfums selon les saisons sans se ruiner.",
      ] },
      { heading: "Comment bien choisir", text: [
        "Fiez-vous à la famille et aux notes indiquées sur la fiche produit, commencez par un petit format, et portez le parfum une journée entière avant de vous faire un avis.",
      ] },
    ],
  },
  {
    slug: "quel-parfum-selon-la-saison-en-tunisie",
    title: "Quel parfum porter selon la saison en Tunisie ?",
    date: "31 décembre 2026", published: "2026-12-31", image: A + "blog-fruity.jpg",
    summary: "Chaleur d’été, soirées d’hiver, mariages et fêtes : quelles familles de parfums privilégier selon la saison en Tunisie.",
    lead: "La chaleur amplifie un parfum, le froid l’atténue. Sous le climat tunisien, adapter sa fragrance à la saison change vraiment l’expérience.",
    sections: [
      { heading: "Été : léger et frais", text: [
        "Quand il fait chaud, la peau diffuse davantage le parfum. Les notes fraîches, aromatiques et fruitées, comme les floraux légers, restent agréables sans devenir entêtantes. Ayez la main légère : une ou deux vaporisations suffisent.",
      ] },
      { heading: "Automne et hiver : chaud et enveloppant", text: [
        "Les températures plus douces laissent de la place aux parfums gourmands, vanillés, orientaux et boisés. Ils tiennent bien sur les vêtements épais et accompagnent parfaitement les soirées.",
      ] },
      { heading: "Printemps : floral et lumineux", text: [
        "Fleur d’oranger, jasmin, rose : le printemps est la saison des floraux, seuls ou relevés d’une touche fruitée.",
      ] },
      { heading: "Mariages, fêtes et grandes occasions", text: [
        "Pour une soirée, on peut choisir une fragrance qui a plus de présence : orientale, ambrée ou gourmande. En journée et dans les lieux fermés, restez sur une application discrète, par égard pour votre entourage.",
      ] },
      { heading: "Une petite garde-robe de parfums", text: [
        "Deux ou trois fragrances suffisent pour couvrir l’année : une fraîche pour l’été, une plus chaude pour l’hiver, et une signature que vous portez en toute saison. Les petits formats permettent de varier sans gaspiller.",
      ] },
    ],
  },
  {
    slug: "30-50-ou-100-ml-quel-format-choisir",
    title: "30, 50 ou 100 ml : quel format de parfum choisir ?",
    date: "31 décembre 2026", published: "2026-12-31", image: A + "hero-zain.jpg",
    summary: "Découverte, usage quotidien ou parfum signature : comment choisir entre les formats 30, 50 et 100 ml.",
    lead: "Le bon format dépend moins du prix que de l’usage : combien de fois par semaine porterez-vous ce parfum, et où ?",
    sections: [
      { heading: "30 ml : pour découvrir et voyager", text: [
        "C’est le format idéal pour essayer une nouvelle fragrance, alterner plusieurs parfums ou glisser un flacon dans son sac.",
      ] },
      { heading: "50 ml : l’équilibre", text: [
        "Pour un parfum porté régulièrement, le 50 ml offre un bon compromis entre durée et budget.",
      ] },
      { heading: "100 ml : pour votre signature", text: [
        "Si vous portez le même parfum presque tous les jours, le grand format est généralement le plus avantageux au millilitre.",
      ] },
      { heading: "Combien de temps dure un flacon ?", text: [
        "À titre indicatif, on compte environ dix vaporisations par millilitre, selon le vaporisateur. Avec trois à quatre vaporisations par jour, un 30 ml accompagne deux à trois mois d’usage quotidien, et un 100 ml plus de six mois.",
      ] },
      { heading: "Notre conseil", text: [
        "Commencez petit pour une fragrance que vous ne connaissez pas encore, puis passez au format supérieur quand elle devient une habitude. Les formats disponibles et leur prix sont indiqués sur chaque fiche produit.",
      ] },
    ],
  },
];
