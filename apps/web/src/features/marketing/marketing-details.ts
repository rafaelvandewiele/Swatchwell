import type { Language } from "../../lib/i18n";
type Row=readonly [string,string,string,string];
const featureDetails = {
  "My wardrobe": [
    [
      "You forget what you own and buy pieces that duplicate what is already in your closet.",
      "Je vergeet wat je bezit en koopt stukken die je eigenlijk al hebt.",
      "Vous oubliez vos vêtements et achetez parfois des doublons.",
      "Du vergisst, was du besitzt, und kaufst ähnliche Stücke erneut."
    ],
    [
      "Add garments with a category, colours, a photo and optional details. Use manual entry or available product-link import. Review and correct the item before saving.",
      "Voeg kleding toe met categorie, kleuren, foto en optionele details. Voeg handmatig toe of importeer via een beschikbare productlink. Controleer en verbeter de gegevens voor je opslaat.",
      "Ajoutez catégorie, couleurs, photo et détails facultatifs. Saisissez les informations ou utilisez un lien disponible. Vérifiez-les avant d’enregistrer.",
      "Füge Kategorie, Farben, Foto und optionale Details hinzu. Nutze manuelle Eingabe oder einen verfügbaren Produktlink. Prüfe die Angaben vor dem Speichern."
    ],
    [
      "Your wardrobe becomes the starting point for outfit suggestions and Premium planning. Your saved pieces are tied to your account.",
      "Je garderobe wordt het vertrekpunt voor outfitsuggesties en Premium-planning. Je bewaarde stukken zijn aan je account gekoppeld.",
      "Votre garde-robe devient la base des suggestions et du planning Premium. Vos pièces enregistrées sont liées à votre compte.",
      "Deine Garderobe bildet die Grundlage für Outfitvorschläge und Premium-Planung. Deine Stücke sind mit deinem Konto verknüpft."
    ]
  ],
  "Color analysis": [
    [
      "A colour may look great on its own but feel different when you wear it.",
      "Een kleur kan op zichzelf mooi zijn, maar anders aanvoelen wanneer je die draagt.",
      "Une couleur peut être belle seule mais différente lorsque vous la portez.",
      "Eine Farbe kann allein schön aussehen, sich getragen aber anders anfühlen."
    ],
    [
      "Answer questions about your undertone, contrast and colour characteristics. Discover your suggested seasonal profile and its palette, including neutrals and accent colours.",
      "Beantwoord vragen over ondertoon, contrast en kleurkenmerken. Ontdek je voorgestelde seizoensprofiel en het palet met neutrale en accentkleuren.",
      "Répondez aux questions sur le sous-ton, le contraste et vos caractéristiques. Découvrez le profil saisonnier suggéré, les neutres et les accents.",
      "Beantworte Fragen zu Unterton, Kontrast und Farbmerkmalen. Entdecke dein empfohlenes Saisonprofil mit Neutral- und Akzentfarben."
    ],
    [
      "Use your palette as a reference when selecting clothes or exploring new combinations. It is guidance, not a rule about what you may wear.",
      "Gebruik je palet als referentie bij kledingkeuzes of nieuwe combinaties. Het is advies, geen regel over wat je mag dragen.",
      "Utilisez votre palette pour choisir vos vêtements ou explorer de nouvelles associations. C’est un conseil, pas une règle.",
      "Nutze deine Palette als Referenz für Kleidung und Kombinationen. Sie ist eine Orientierung, keine Vorschrift."
    ]
  ],
  "Outfits": [
    [
      "You reach for the same familiar combination because it is easier than exploring the rest of your wardrobe.",
      "Je grijpt naar dezelfde vertrouwde combinatie omdat dat makkelijker is dan de rest van je garderobe te ontdekken.",
      "Vous choisissez toujours la même tenue car c’est plus simple que d’explorer votre garde-robe.",
      "Du greifst zum gleichen vertrauten Outfit, weil das einfacher ist als neue Kombinationen."
    ],
    [
      "Add the garment categories needed for a complete outfit, then generate looks using your own pieces. Compare the colour compatibility explanation and save your favourites.",
      "Voeg de kledingcategorieën voor een volledige outfit toe en genereer looks met je eigen stukken. Vergelijk de uitleg over kleurcompatibiliteit en bewaar je favorieten.",
      "Ajoutez les catégories nécessaires à une tenue complète puis générez des looks avec vos pièces. Comparez les explications de couleurs et enregistrez vos favoris.",
      "Füge die Kategorien für ein vollständiges Outfit hinzu und generiere Looks aus deinen Stücken. Vergleiche die Farberklärungen und speichere Favoriten."
    ],
    [
      "Get outfit ideas from the things you actually own, rather than inspiration that requires an entirely new wardrobe.",
      "Krijg outfitideeën met kleding die je echt bezit, in plaats van inspiratie waarvoor je alles opnieuw moet kopen.",
      "Obtenez des idées avec vos propres vêtements, plutôt qu’une inspiration qui exige une nouvelle garde-robe.",
      "Erhalte Outfitideen aus deiner vorhandenen Kleidung statt Inspiration, für die du alles neu kaufen müsstest."
    ]
  ],
  "Colour combinations": [
    [
      "It is difficult to picture how three separate colours will look when worn together.",
      "Het is moeilijk om je voor te stellen hoe drie losse kleuren eruitzien wanneer je ze samen draagt.",
      "Il est difficile d’imaginer trois couleurs séparées portées ensemble.",
      "Es ist schwer, sich drei einzelne Farben zusammen getragen vorzustellen."
    ],
    [
      "Start with an upper layer or trousers and choose compatible colours for the three illustrated pieces. All three palettes and the layered preview remain visible. Explore the complete catalogue in Premium.",
      "Begin met een bovenstuk of broek en kies passende kleuren voor de drie geïllustreerde stukken. Alle drie paletten en de gelaagde preview blijven zichtbaar. Ontdek de volledige catalogus met Premium.",
      "Commencez par une veste ou un pantalon et choisissez les couleurs compatibles des trois pièces illustrées. Les palettes et l’aperçu restent visibles. Explorez le catalogue complet avec Premium.",
      "Beginne mit einer oberen Schicht oder Hose und wähle passende Farben für drei illustrierte Stücke. Alle Paletten und die Vorschau bleiben sichtbar. Entdecke den vollständigen Katalog mit Premium."
    ],
    [
      "Experiment without changing your wardrobe. See the visual balance immediately, then apply what you like to your real clothing.",
      "Experimenteer zonder je garderobe te veranderen. Zie de visuele balans onmiddellijk en pas toe wat je mooi vindt op je echte kleding.",
      "Expérimentez sans modifier votre garde-robe. Voyez l’équilibre visuel immédiatement puis appliquez vos préférences à vos vêtements.",
      "Experimentiere, ohne deine Garderobe zu verändern. Sieh sofort die visuelle Balance und übertrage deine Favoriten auf echte Kleidung."
    ]
  ],
  "Weekly planner": [
    [
      "Choosing an outfit from scratch every morning makes it harder to vary your looks.",
      "Elke ochtend opnieuw een outfit kiezen maakt het moeilijker om te variëren.",
      "Choisir une tenue chaque matin rend la variation plus difficile.",
      "Jeden Morgen ein Outfit neu zu wählen erschwert Abwechslung."
    ],
    [
      "Generate a seven-day plan using your wardrobe. Keep outfits you like in place and refresh the plan around them. Review your combinations before the week begins.",
      "Genereer een zevendaags plan met je garderobe. Houd outfits die je mooi vindt vast en vernieuw de rest van het plan. Bekijk je combinaties vóór de week begint.",
      "Générez un planning sur sept jours avec vos vêtements. Conservez les tenues appréciées et actualisez le reste. Vérifiez les associations avant la semaine.",
      "Generiere einen Sieben-Tage-Plan mit deiner Garderobe. Behalte Lieblingslooks bei und aktualisiere den Rest. Prüfe die Kombinationen vor Wochenbeginn."
    ],
    [
      "Make outfit decisions in advance and create more variety across the week.",
      "Maak outfitkeuzes vooraf en creëer meer variatie doorheen de week.",
      "Décidez de vos tenues à l’avance et variez les looks au fil de la semaine.",
      "Triff Outfitentscheidungen im Voraus und sorge für mehr Abwechslung über die Woche."
    ]
  ],
  "Wardrobe insights": [
    [
      "Favourite clothes get worn again and again while less familiar pieces stay out of sight.",
      "Favoriete kleding draag je steeds opnieuw terwijl minder vertrouwde stukken uit beeld verdwijnen.",
      "Les favoris sont portés encore et encore tandis que d’autres pièces restent oubliées.",
      "Lieblingskleidung wird immer wieder getragen, während andere Stücke aus dem Blick geraten."
    ],
    [
      "Use your recorded wardrobe and wear activity to explore which pieces are used and which deserve another look.",
      "Gebruik je vastgelegde garderobe en draagactiviteit om te ontdekken welke stukken je gebruikt en welke een nieuwe blik verdienen.",
      "Utilisez votre garde-robe et votre historique pour voir les pièces portées et celles à redécouvrir.",
      "Nutze deine erfasste Garderobe und Trageaktivität, um genutzte und vergessene Stücke zu erkennen."
    ],
    [
      "Make more informed decisions about the clothes you already own before buying another piece.",
      "Maak beter geïnformeerde keuzes over je huidige kleding voordat je iets nieuws koopt.",
      "Prenez des décisions plus éclairées sur vos vêtements avant un nouvel achat.",
      "Triff besser informierte Entscheidungen über deine Kleidung, bevor du etwas Neues kaufst."
    ]
  ],
  "Shopping check": [
    [
      "Something can look appealing in a shop without fitting the clothes you have at home.",
      "Iets kan aantrekkelijk lijken in een winkel zonder bij je kleding thuis te passen.",
      "Une pièce peut séduire en boutique sans s’accorder avec vos vêtements.",
      "Ein Stück kann im Geschäft gefallen, ohne zu deiner vorhandenen Kleidung zu passen."
    ],
    [
      "Add a possible purchase to Shopping Check and compare it with your wardrobe. Review the suggested combinations and save an item to your private shortlist if you want to consider it later.",
      "Voeg een mogelijke aankoop toe aan Shopping Check en vergelijk die met je garderobe. Bekijk voorgestelde combinaties en bewaar het stuk desgewenst op je privéshortlist.",
      "Ajoutez un achat potentiel à Shopping Check et comparez-le à votre garde-robe. Examinez les associations et conservez la pièce dans votre liste privée si besoin.",
      "Füge einen möglichen Kauf zu Shopping Check hinzu und vergleiche ihn mit deiner Garderobe. Prüfe Vorschläge und speichere das Stück bei Bedarf in deiner privaten Merkliste."
    ],
    [
      "Buy with a clearer idea of how you might actually wear a piece, rather than judging it in isolation.",
      "Koop met een duidelijker idee hoe je het stuk echt zou dragen, in plaats van het los te beoordelen.",
      "Achetez en sachant mieux comment vous pourriez porter la pièce, au lieu de l’évaluer seule.",
      "Kaufe mit einer besseren Vorstellung davon, wie du das Stück tragen würdest, statt es isoliert zu beurteilen."
    ]
  ],
  "Style profiles": [
    [
      "The outfit that works for an ordinary day may not match the preferences you have for work, a dinner or another occasion.",
      "De outfit die werkt op een gewone dag past misschien niet bij je voorkeuren voor werk, een etentje of een andere gelegenheid.",
      "Une tenue de tous les jours ne correspond pas toujours à vos préférences pour le travail, un dîner ou une autre occasion.",
      "Das Alltagsoutfit passt nicht immer zu deinen Vorlieben für Arbeit, Abendessen oder andere Anlässe."
    ],
    [
      "Create reusable occasion-based style preferences and use them when generating outfits and planning your week.",
      "Maak herbruikbare stijlvoorkeuren per gelegenheid en gebruik ze bij outfits en je weekplanning.",
      "Créez des préférences réutilisables par occasion et utilisez-les pour vos tenues et votre planning.",
      "Erstelle wiederverwendbare Stilvorlieben für Anlässe und nutze sie für Outfitvorschläge und Wochenplanung."
    ],
    [
      "Keep the way you dress connected to your own preferences without entering them anew every time.",
      "Houd je kledingkeuzes verbonden met je voorkeuren zonder ze telkens opnieuw in te voeren.",
      "Gardez vos choix vestimentaires liés à vos préférences sans les ressaisir à chaque fois.",
      "Verbinde deine Outfitwahl mit deinen Vorlieben, ohne sie jedes Mal erneut einzugeben."
    ]
  ],
  "Travel capsule": [
    [
      "Packing separate outfits for every day can lead to unnecessary duplicates and difficult last-minute decisions.",
      "Losse outfits inpakken voor elke dag kan leiden tot onnodige dubbels en lastminutekeuzes.",
      "Préparer des tenues séparées pour chaque jour peut créer des doublons et des décisions de dernière minute.",
      "Einzelne Outfits für jeden Reisetag können zu unnötigen Duplikaten und spontanen Entscheidungen führen."
    ],
    [
      "Build a trip capsule from your existing wardrobe. Review day-by-day outfit suggestions and the resulting packing list before you leave.",
      "Bouw een reiscapsule uit je bestaande garderobe. Bekijk dagelijkse outfitsuggesties en de paklijst vóór je vertrekt.",
      "Créez une capsule de voyage avec vos vêtements. Vérifiez les suggestions quotidiennes et la liste de bagages avant le départ.",
      "Erstelle eine Reisekapsel aus deiner vorhandenen Garderobe. Prüfe Tagesoutfits und Packliste vor der Abreise."
    ],
    [
      "Pack pieces with combinations in mind, rather than filling your bag with unrelated possibilities.",
      "Pak kleding in met combinaties in gedachten, in plaats van je tas met losse mogelijkheden te vullen.",
      "Préparez vos bagages en pensant aux associations plutôt qu’en accumulant des possibilités sans lien.",
      "Packe mit passenden Kombinationen im Kopf, statt viele unverbundene Möglichkeiten mitzunehmen."
    ]
  ],
  "Outfit history": [
    [
      "It is easy to forget what you wore recently or which garments are temporarily unavailable.",
      "Je vergeet makkelijk wat je recent droeg of welke kleding tijdelijk niet beschikbaar is.",
      "On oublie facilement ce qu’on a porté récemment ou les pièces momentanément indisponibles.",
      "Es ist leicht zu vergessen, was du zuletzt getragen hast oder was vorübergehend nicht verfügbar ist."
    ],
    [
      "Record worn outfits, track garment availability and use your rotation preferences when planning future looks.",
      "Registreer gedragen outfits, houd beschikbaarheid bij en gebruik rotatievoorkeuren bij het plannen van toekomstige looks.",
      "Enregistrez les tenues portées, suivez la disponibilité des pièces et utilisez vos préférences de rotation pour vos prochains looks.",
      "Erfasse getragene Outfits, verwalte die Verfügbarkeit und nutze Rotationsvorlieben bei zukünftigen Looks."
    ],
    [
      "Keep a more practical picture of your real dressing routine and avoid unnecessary repeats.",
      "Behoud een praktischer beeld van je echte kledingroutine en vermijd onnodige herhaling.",
      "Gardez une vision concrète de vos habitudes et évitez les répétitions inutiles.",
      "Behalte einen praktischen Überblick über deine Kleidungsroutine und vermeide unnötige Wiederholungen."
    ]
  ]
} as const satisfies Record<string,readonly [Row,Row,Row]>;
const solutionDetails = {
  "everyday": [
    [
      "You have five minutes before leaving and still haven't decided what to wear.",
      "Je hebt vijf minuten voor je vertrekt en weet nog niet wat je aantrekt.",
      "Il vous reste cinq minutes avant de partir et vous ne savez pas quoi porter.",
      "Du hast fünf Minuten bis zum Aufbruch und weißt noch nicht, was du anziehen sollst."
    ],
    [
      "Instead of taking the same trousers and shirt again, open Outfits, pick a suggestion based on your saved clothes and keep the combination if you like it. With Premium, record what you wore so future planning has more context.",
      "In plaats van opnieuw dezelfde broek en hetzelfde hemd te nemen, open je Outfits, kies je een suggestie uit je bewaarde kleding en bewaar je de combinatie als die bevalt. Met Premium registreer je wat je droeg voor meer context bij latere planning.",
      "Au lieu de reprendre le même pantalon et la même chemise, ouvrez Tenues, choisissez une suggestion issue de vos pièces et enregistrez-la si elle vous plaît. Avec Premium, notez ce que vous portez pour vos futurs plans.",
      "Statt wieder dieselbe Hose und dasselbe Hemd zu wählen, öffne Outfits, wähle einen Vorschlag aus deinen Stücken und speichere ihn bei Gefallen. Mit Premium erfasse, was du getragen hast, für spätere Planung."
    ]
  ],
  "colour": [
    [
      "You like a blazer but aren't sure which shirt and trousers would complement it.",
      "Je vindt een blazer mooi, maar weet niet welk hemd en welke broek erbij passen.",
      "Une veste vous plaît, mais vous hésitez sur la chemise et le pantalon.",
      "Dir gefällt ein Blazer, aber du weißt nicht, welches Hemd und welche Hose dazu passen."
    ],
    [
      "Discover your seasonal palette with Colour Analysis. Use the Premium colour studio to compare colour families on the actual garment illustrations, then decide which palette you would like to try with your own clothes.",
      "Ontdek je seizoenspalet met Kleuranalyse. Vergelijk kleurfamilies in de Premium-kleurstudio op de echte kledingillustraties en kies welk palet je met je eigen kleding wilt proberen.",
      "Découvrez votre palette saisonnière avec l’analyse couleur. Comparez les familles de couleurs sur les illustrations du studio Premium, puis choisissez la palette à essayer avec vos vêtements.",
      "Entdecke deine Saisonpalette mit der Farbanalyse. Vergleiche Farbfamilien auf den Kleidungsillustrationen im Premium-Farbstudio und entscheide, welche Palette du mit deiner Kleidung ausprobieren willst."
    ]
  ],
  "weekly": [
    [
      "Your week includes ordinary days, appointments and a dinner. You do not want to decide every morning.",
      "Je week bevat gewone dagen, afspraken en een etentje. Je wilt niet elke ochtend beslissen.",
      "Votre semaine comprend des journées ordinaires, des rendez-vous et un dîner. Vous ne voulez pas décider chaque matin.",
      "Deine Woche umfasst Alltag, Termine und ein Abendessen. Du willst nicht jeden Morgen entscheiden."
    ],
    [
      "Open Weekly Planner and generate seven outfits from your wardrobe. Keep the look you want for a particular day, then refresh other combinations as needed. Track worn looks to inform future rotation.",
      "Open Weekplanner en genereer zeven outfits uit je garderobe. Behoud de look voor een bepaalde dag en vernieuw andere combinaties indien nodig. Registreer gedragen looks voor toekomstige rotatie.",
      "Ouvrez le planning hebdomadaire et générez sept tenues. Gardez le look souhaité pour une journée et actualisez les autres si nécessaire. Notez les tenues portées pour la rotation future.",
      "Öffne den Wochenplan und generiere sieben Outfits aus deiner Garderobe. Behalte den Look für einen bestimmten Tag und aktualisiere andere Kombinationen bei Bedarf. Erfasse getragene Looks für künftige Rotation."
    ]
  ],
  "wardrobe": [
    [
      "The back of your closet contains clothes you rarely remember to wear.",
      "Achteraan in je kast ligt kleding die je zelden denkt te dragen.",
      "Au fond de votre armoire se trouvent des vêtements auxquels vous pensez rarement.",
      "Hinten im Schrank liegt Kleidung, an die du selten denkst."
    ],
    [
      "Catalogue those pieces and give them accurate colours and categories. Use wardrobe insights to review your recorded wear habits, then explore new outfits with a piece you have overlooked.",
      "Breng die stukken in kaart met juiste kleuren en categorieën. Bekijk je vastgelegde draaggewoonten via garderobe-inzichten en ontdek nieuwe outfits met vergeten kleding.",
      "Répertoriez ces pièces avec leurs couleurs et catégories. Consultez vos habitudes enregistrées dans les statistiques puis explorez de nouvelles tenues avec une pièce oubliée.",
      "Erfasse diese Stücke mit passenden Farben und Kategorien. Prüfe deine Tragegewohnheiten in den Garderobeeinblicken und entdecke neue Outfits mit einem vergessenen Stück."
    ]
  ],
  "shopping": [
    [
      "You are considering a new sweater, but don't know if it works with your existing trousers and shirts.",
      "Je overweegt een nieuwe trui, maar weet niet of die bij je bestaande broeken en hemden past.",
      "Vous envisagez un pull, mais ignorez s’il s’accorde avec vos pantalons et chemises.",
      "Du überlegst, einen Pullover zu kaufen, weißt aber nicht, ob er zu deinen Hosen und Hemden passt."
    ],
    [
      "Enter the potential purchase in Shopping Check, see the suggested ways it could fit into your wardrobe and save it to your shortlist if you're not ready to decide.",
      "Voer de mogelijke aankoop in bij Shopping Check, bekijk hoe die in je garderobe zou kunnen passen en bewaar het stuk op je shortlist als je nog niet wilt beslissen.",
      "Ajoutez l’achat potentiel à Shopping Check, voyez comment il pourrait s’intégrer à votre garde-robe et gardez-le dans votre liste si vous hésitez.",
      "Gib den möglichen Kauf in Shopping Check ein, sieh, wie er in deine Garderobe passen könnte, und speichere ihn bei Bedarf auf deiner Merkliste."
    ]
  ],
  "occasion": [
    [
      "You dress differently for a casual weekend than for a more formal appointment.",
      "Je kleedt je anders voor een ontspannen weekend dan voor een formelere afspraak.",
      "Vous vous habillez différemment pour un week-end décontracté et un rendez-vous formel.",
      "Für ein entspanntes Wochenende kleidest du dich anders als für einen formellen Termin."
    ],
    [
      "Create style profiles for the occasions you care about. Apply a profile when generating outfits, then review the result and save the looks you want to revisit.",
      "Maak stijlprofielen voor de gelegenheden die voor jou belangrijk zijn. Pas een profiel toe bij het genereren van outfits, bekijk het resultaat en bewaar je favoriete looks.",
      "Créez des profils pour vos occasions. Appliquez un profil lors de la génération de tenues, vérifiez le résultat et enregistrez les looks à retrouver.",
      "Erstelle Stilprofile für wichtige Anlässe. Wende ein Profil beim Generieren von Outfits an, prüfe das Ergebnis und speichere deine Favoriten."
    ]
  ],
  "travel": [
    [
      "You are packing for a trip and would like several outfits without bringing your entire closet.",
      "Je pakt voor een reis en wilt meerdere outfits zonder je volledige kledingkast mee te nemen.",
      "Vous préparez un voyage et voulez plusieurs tenues sans emporter toute votre garde-robe.",
      "Du packst für eine Reise und möchtest mehrere Outfits, ohne die ganze Garderobe mitzunehmen."
    ],
    [
      "Create a Travel Capsule using your own pieces. Review the daily outfits, check the packing list and adjust it around the activities you have planned.",
      "Maak een reiscapsule met je eigen kleding. Bekijk de dagelijkse outfits, controleer de paklijst en stem die af op je geplande activiteiten.",
      "Créez une capsule voyage avec vos pièces. Vérifiez les tenues quotidiennes et la liste de bagages, puis adaptez-la à vos activités prévues.",
      "Erstelle eine Reisekapsel mit deinen Stücken. Prüfe Tagesoutfits und Packliste und passe sie an deine geplanten Aktivitäten an."
    ]
  ]
} as const satisfies Record<string,readonly [Row,Row]>;
export type FeatureDetailKey=keyof typeof featureDetails;
export type SolutionDetailKey=keyof typeof solutionDetails;
const index:Record<Language,number>={en:0,nl:1,fr:2,de:3};
export function featureDetail(language:Language,key:FeatureDetailKey){return featureDetails[key].map(row=>row[index[language]]);}
export function solutionDetail(language:Language,key:SolutionDetailKey){return solutionDetails[key].map(row=>row[index[language]]);}
