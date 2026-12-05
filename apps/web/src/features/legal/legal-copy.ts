import type { Language } from "../../lib/i18n";
import type { Page } from "../../lib/routes";

type Localized = readonly [string,string,string,string];
type Section = { id:string; title:Localized; body:Localized };
type Document = { title:Localized; intro:Localized; sections:readonly Section[] };

export const LEGAL_LINKS = [
  {page:"Privacy policy",kind:"privacy",href:"/privacy"},
  {page:"Terms and conditions",kind:"terms",href:"/terms"},
  {page:"Cookie policy",kind:"cookies",href:"/cookies"},
  {page:"Subscription policy",kind:"subscription",href:"/subscription-policy"},
  {page:"Acceptable use policy",kind:"acceptable",href:"/acceptable-use"},
  {page:"Legal notice",kind:"notice",href:"/legal-notice"},
] as const satisfies readonly {page:Page;kind:string;href:string}[];
export type LegalKind=typeof LEGAL_LINKS[number]["kind"];

const documents = {
  "privacy": {
    "title": [
      "Privacy policy",
      "Privacybeleid",
      "Politique de confidentialité",
      "Datenschutzerklärung"
    ],
    "intro": [
      "How Swatchwell processes personal data when you browse the website, create an account or use the wardrobe and subscription features.",
      "Hoe Swatchwell persoonsgegevens verwerkt wanneer je de website bezoekt, een account maakt of de kledingkast- en abonnementsfuncties gebruikt.",
      "Comment Swatchwell traite les données personnelles lorsque vous visitez le site, créez un compte ou utilisez la garde-robe et l’abonnement.",
      "Wie Swatchwell personenbezogene Daten beim Websitebesuch, bei der Kontoerstellung und bei der Nutzung von Garderoben- und Abofunktionen verarbeitet."
    ],
    "sections": [
      {
        "id": "controller",
        "title": [
          "Who is responsible",
          "Wie is verantwoordelijk",
          "Responsable du traitement",
          "Verantwortlicher"
        ],
        "body": [
          "Swatchwell is operated by the legal entity identified in the legal notice. The operator is the controller under the GDPR. Contact the operator for privacy questions and rights requests using the contact details below. The operator must identify any applicable data protection officer separately.",
          "Swatchwell wordt uitgebaat door de juridische entiteit die in de wettelijke vermeldingen staat. De uitbater is de verwerkingsverantwoordelijke volgens de AVG. Gebruik de contactgegevens hieronder voor privacyvragen en verzoeken. Indien van toepassing worden de gegevens van de functionaris voor gegevensbescherming afzonderlijk vermeld.",
          "Swatchwell est exploité par l’entité juridique indiquée dans les mentions légales. L’exploitant est le responsable du traitement au sens du RGPD. Utilisez les coordonnées ci-dessous pour les questions et demandes relatives à vos droits. Le délégué à la protection des données est indiqué séparément le cas échéant.",
          "Swatchwell wird von der im Impressum genannten Rechtseinheit betrieben. Diese ist Verantwortliche im Sinne der DSGVO. Nutze die nachstehenden Kontaktdaten für Datenschutzfragen und Rechteanträge. Ein gegebenenfalls erforderlicher Datenschutzbeauftragter wird gesondert benannt."
        ]
      },
      {
        "id": "account",
        "title": [
          "Account and authentication",
          "Account en aanmelding",
          "Compte et authentification",
          "Konto und Anmeldung"
        ],
        "body": [
          "When you register we process your name, email address, language, authentication credentials through our authentication provider, verification status, account ID and session information. These enable registration, sign-in, email verification, password recovery, account settings and requested cross-device access. We do not need your password in support correspondence. Required fields are necessary to create or operate the account; optional information can be omitted.",
          "Bij registratie verwerken we je naam, e-mailadres, taal, aanmeldgegevens via onze authenticatieprovider, verificatiestatus, account-ID en sessie-informatie. Daarmee maken we registratie, aanmelding, e-mailverificatie, wachtwoordherstel, instellingen en gevraagde toegang op meerdere apparaten mogelijk. Stuur nooit je wachtwoord naar de klantenservice. Verplichte velden zijn nodig voor het account; optionele informatie mag je weglaten.",
          "Lors de l’inscription, nous traitons le nom, l’adresse e-mail, la langue, les identifiants via notre prestataire d’authentification, le statut de vérification, l’identifiant du compte et la session. Ces données permettent l’inscription, la connexion, la vérification, la récupération du mot de passe, les paramètres et l’accès demandé sur plusieurs appareils. N’envoyez jamais votre mot de passe à l’assistance. Les champs obligatoires sont nécessaires au compte ; les autres sont facultatifs.",
          "Bei der Registrierung verarbeiten wir Name, E-Mail, Sprache, Zugangsdaten über unseren Authentifizierungsanbieter, Verifizierungsstatus, Konto-ID und Sitzungsinformationen. Sie ermöglichen Registrierung, Anmeldung, E-Mail-Bestätigung, Passwortwiederherstellung, Einstellungen und gewünschten Gerätezugriff. Sende dein Passwort nie an den Support. Pflichtfelder sind für das Konto erforderlich; optionale Angaben kannst du weglassen."
        ]
      },
      {
        "id": "wardrobe",
        "title": [
          "Wardrobe, colour and planning data",
          "Kledingkast-, kleur- en planningsgegevens",
          "Garde-robe, couleurs et planification",
          "Garderoben-, Farb- und Planungsdaten"
        ],
        "body": [
          "Depending on the tools you use, we process garment names, categories, brands, notes, colours, patterns, images and source links; colour-questionnaire answers or results; saved outfit combinations; wardrobe availability, wear history and preferences; travel dates, destination text and packing lists; weekly plans, shopping shortlist entries and style profiles. We use these to provide the features you request. Do not upload sensitive information or photos identifying other people unless you have an appropriate lawful basis and permission where required. Garment photos are optional.",
          "Afhankelijk van je gebruik verwerken we namen, categorieën, merken, notities, kleuren, patronen, afbeeldingen en bronlinks van kleding; antwoorden of resultaten van kleurvragen; bewaarde outfits; beschikbaarheid, draaggeschiedenis en voorkeuren; reisdata, bestemmingstekst en paklijsten; weekplannen, aankoopshortlists en stijlprofielen. We gebruiken dit voor de gevraagde functies. Upload geen gevoelige informatie of herkenbare foto’s van anderen zonder passende rechtsgrond en waar nodig toestemming. Kledingfoto’s zijn optioneel.",
          "Selon les outils utilisés, nous traitons les noms, catégories, marques, notes, couleurs, motifs, images et liens des vêtements ; réponses ou résultats du questionnaire couleur ; tenues enregistrées, disponibilité, historique et préférences ; dates de voyage, destination et listes de bagages ; plannings, listes d’achats et profils de style. Ces données servent aux fonctionnalités demandées. N’importez pas d’informations sensibles ou de photos identifiant autrui sans base légale appropriée et autorisation si nécessaire. Les photos de vêtements sont facultatives.",
          "Je nach Nutzung verarbeiten wir Namen, Kategorien, Marken, Notizen, Farben, Muster, Bilder und Quelllinks von Kleidung; Antworten oder Ergebnisse des Farbfragebogens; gespeicherte Outfits, Verfügbarkeit, Trageverlauf und Vorlieben; Reisedaten, Zieltext und Packlisten; Wochenpläne, Einkaufsmerkliste und Stilprofile. Dies dient den gewünschten Funktionen. Lade keine sensiblen Daten oder identifizierbaren Fotos anderer ohne geeignete Rechtsgrundlage und gegebenenfalls Erlaubnis hoch. Kleidungsfotos sind optional."
        ]
      },
      {
        "id": "imports",
        "title": [
          "Importing product links",
          "Productlinks importeren",
          "Importation de liens produits",
          "Produktlinks importieren"
        ],
        "body": [
          "If you request a product import, the service sends the URL to its backend and may retrieve a public product page and image from the relevant retailer or its image host. The retailer receives an ordinary network request, including the requested URL and technical connection data. We use public product metadata, not your retailer login. Import limits may be recorded against your account. Avoid links containing private tokens or personal details. Manual entry is an alternative; retailer pages have their own privacy notices.",
          "Wanneer je een product importeert, stuurt de dienst de URL naar de backend, die een openbare productpagina en afbeelding kan ophalen bij de winkel of afbeeldingshost. De winkel ontvangt een normaal netwerkverzoek met de opgevraagde URL en technische verbindingsgegevens. We gebruiken openbare productmetadata, niet je winkelaccount. Importlimieten kunnen aan je account worden gekoppeld. Vermijd links met privétokens of persoonsgegevens. Handmatige invoer blijft mogelijk; winkels hebben hun eigen privacybeleid.",
          "Si vous demandez une importation, le service transmet l’URL à son serveur, qui peut récupérer une page publique et une image auprès du commerçant ou de son hébergeur d’images. Le commerçant reçoit une requête réseau avec l’URL demandée et les données techniques de connexion. Nous utilisons des métadonnées publiques, pas vos identifiants marchands. Les limites d’importation peuvent être liées au compte. Évitez les liens contenant des jetons privés ou données personnelles. La saisie manuelle reste possible ; les commerçants ont leurs propres politiques.",
          "Bei einem Produktimport sendet der Dienst die URL an sein Backend, das eine öffentliche Produktseite und ein Bild beim Händler oder Bildhost abrufen kann. Der Händler erhält eine Netzwerkanfrage mit URL und technischen Verbindungsdaten. Wir nutzen öffentliche Produktmetadaten, nicht deine Händler-Zugangsdaten. Importlimits können dem Konto zugeordnet werden. Vermeide Links mit privaten Tokens oder personenbezogenen Angaben. Manuelle Eingabe bleibt möglich; Händler haben eigene Datenschutzhinweise."
        ]
      },
      {
        "id": "payment",
        "title": [
          "Payments and correspondence",
          "Betalingen en communicatie",
          "Paiements et correspondance",
          "Zahlungen und Kommunikation"
        ],
        "body": [
          "For Premium, we process subscription status, customer and subscription identifiers, billing events and information needed to administer access, payments and invoices. Stripe hosts checkout and the billing portal; full payment-card details are entered there, not into Swatchwell’s own wardrobe forms. We may receive billing contact information and payment status. Transactional emails support account verification, recovery, deletion and billing. Support messages and relevant account references are used to resolve your request. Never send card numbers, passwords or recovery tokens to support.",
          "Voor Premium verwerken we abonnementsstatus, klant- en abonnements-ID’s, facturatiegebeurtenissen en gegevens voor toegang, betalingen en facturen. Stripe host de betaalpagina en het facturatieportaal; volledige kaartgegevens voer je daar in, niet in de kledingkastformulieren van Swatchwell. We kunnen facturatiecontactgegevens en betaalstatus ontvangen. Functionele e-mails ondersteunen verificatie, herstel, verwijdering en facturatie. Supportberichten en relevante accountreferenties dienen om je verzoek te behandelen. Stuur geen kaartnummers, wachtwoorden of hersteltokens.",
          "Pour Premium, nous traitons le statut de l’abonnement, les identifiants client et abonnement, les événements de facturation et les informations nécessaires aux accès, paiements et factures. Stripe héberge le paiement et le portail de facturation ; les coordonnées bancaires complètes y sont saisies, pas dans les formulaires de garde-robe. Nous pouvons recevoir des coordonnées de facturation et le statut du paiement. Les e-mails transactionnels concernent la vérification, la récupération, la suppression et la facturation. Les messages d’assistance servent à traiter votre demande. N’envoyez ni numéros de carte, ni mots de passe, ni jetons.",
          "Für Premium verarbeiten wir Abostatus, Kunden- und Abonnementkennungen, Abrechnungsereignisse und Informationen zur Verwaltung von Zugang, Zahlungen und Rechnungen. Stripe hostet Checkout und Abrechnungsportal; vollständige Kartendaten gibst du dort ein, nicht in Garderobenformularen. Wir können Rechnungskontaktdaten und Zahlungsstatus erhalten. Transaktions-E-Mails dienen Bestätigung, Wiederherstellung, Löschung und Abrechnung. Supportnachrichten und Kontoreferenzen dienen der Bearbeitung deiner Anfrage. Sende keine Kartennummern, Passwörter oder Wiederherstellungs-Tokens."
        ]
      },
      {
        "id": "technical",
        "title": [
          "Technical information and security",
          "Technische gegevens en beveiliging",
          "Données techniques et sécurité",
          "Technische Daten und Sicherheit"
        ],
        "body": [
          "Hosting, authentication and service providers can process IP addresses, request times, device or browser information, error information and security logs to deliver the service, detect abuse, troubleshoot problems and protect accounts. We use account-scoped access controls and private photo storage in the cloud architecture. No system is risk-free. See the cookie policy for device storage.",
          "Hosting-, authenticatie- en dienstverleners kunnen IP-adressen, tijdstippen, apparaat- of browserinformatie, foutgegevens en beveiligingslogs verwerken voor dienstverlening, misbruikdetectie, probleemoplossing en accountbeveiliging. De cloudarchitectuur gebruikt accountgebonden toegangscontrole en privéfoto-opslag. Geen enkel systeem is risicoloos. Zie het cookiebeleid voor apparaatopslag.",
          "Les prestataires d’hébergement, d’authentification et de service peuvent traiter adresses IP, horaires des requêtes, données de navigateur ou appareil, erreurs et journaux de sécurité pour fournir le service, détecter les abus et protéger les comptes. L’architecture cloud utilise des contrôles d’accès par compte et un stockage privé des photos. Aucun système n’est sans risque. Consultez la politique cookies pour le stockage local.",
          "Hosting-, Authentifizierungs- und Dienstleister können IP-Adressen, Anfragezeiten, Browser- oder Geräteinformationen, Fehlerdaten und Sicherheitsprotokolle verarbeiten, um den Dienst bereitzustellen, Missbrauch zu erkennen, Fehler zu beheben und Konten zu schützen. Die Cloud-Architektur nutzt kontobezogene Zugriffskontrollen und privaten Fotospeicher. Kein System ist risikofrei. Siehe Cookie-Richtlinie zur Gerätespeicherung."
        ]
      },
      {
        "id": "bases",
        "title": [
          "Purposes and legal bases",
          "Doeleinden en rechtsgronden",
          "Finalités et bases légales",
          "Zwecke und Rechtsgrundlagen"
        ],
        "body": [
          "Contract performance or pre-contractual steps requested by you (GDPR Article 6(1)(b)): account, requested wardrobe tools, import, subscriptions and service communications. Legal obligation (Article 6(1)(c)): applicable accounting, tax and consumer-law duties. Legitimate interests (Article 6(1)(f)): proportionate fraud prevention, security, reliability, support and legal claims, balanced against your rights. Consent (Article 6(1)(a)): optional processing only where a specific consent is requested, such as non-essential tracking if introduced; you may withdraw it. Providing optional wardrobe information is not a blanket consent to unrelated uses.",
          "Uitvoering van de overeenkomst of door jou gevraagde precontractuele stappen (AVG art. 6, lid 1, b): account, gevraagde kledingkastfuncties, import, abonnementen en dienstberichten. Wettelijke verplichting (c): toepasselijke boekhoud-, fiscale en consumentenverplichtingen. Gerechtvaardigd belang (f): proportionele fraudepreventie, beveiliging, betrouwbaarheid, support en rechtsvorderingen, afgewogen tegen je rechten. Toestemming (a): optionele verwerking waarvoor specifieke toestemming wordt gevraagd, zoals niet-noodzakelijke tracking indien ingevoerd; je kunt die intrekken. Optionele kledinggegevens verstrekken is geen algemene toestemming voor andere doelen.",
          "Exécution du contrat ou mesures précontractuelles demandées (RGPD art. 6, §1, b) : compte, outils demandés, importation, abonnement et messages de service. Obligation légale (c) : obligations comptables, fiscales et de protection du consommateur. Intérêts légitimes (f) : prévention proportionnée de la fraude, sécurité, fiabilité, assistance et défense des droits, mis en balance avec vos droits. Consentement (a) : traitements facultatifs faisant l’objet d’un consentement spécifique, notamment le suivi non essentiel s’il est introduit ; vous pouvez le retirer. Les données facultatives de garde-robe ne valent pas consentement général.",
          "Vertragserfüllung oder gewünschte vorvertragliche Maßnahmen (Art. 6 Abs. 1 lit. b DSGVO): Konto, angeforderte Garderobenfunktionen, Import, Abos und Dienstnachrichten. Rechtliche Verpflichtung (lit. c): anwendbare Buchführungs-, Steuer- und Verbraucherpflichten. Berechtigte Interessen (lit. f): verhältnismäßige Betrugsprävention, Sicherheit, Zuverlässigkeit, Support und Rechtsansprüche, abgewogen gegen deine Rechte. Einwilligung (lit. a): optionale Verarbeitung mit gesonderter Einwilligung, etwa nicht notwendiges Tracking, falls eingeführt; widerrufbar. Freiwillige Garderobendaten sind keine pauschale Einwilligung."
        ]
      },
      {
        "id": "recipients",
        "title": [
          "Service providers and recipients",
          "Dienstverleners en ontvangers",
          "Prestataires et destinataires",
          "Dienstleister und Empfänger"
        ],
        "body": [
          "The current service architecture uses Cloudflare for website delivery and security; Supabase for authentication, database, private storage and backend functions; Stripe for payment, subscription and billing services; and Resend for transactional email. Their roles depend on the particular processing and contract; payment providers may also act as independent controllers for their own legal and fraud-prevention duties. Public product imports involve the requested retailer or image host. Data may be disclosed to authorised staff, advisers or authorities only where necessary and lawfully permitted or required. The provider/region and transfer information below must be completed from actual contracts.",
          "De huidige architectuur gebruikt Cloudflare voor websitelevering en beveiliging; Supabase voor authenticatie, database, privéopslag en backendfuncties; Stripe voor betalingen, abonnementen en facturatie; Resend voor functionele e-mails. Hun rol hangt af van de verwerking en overeenkomst; betaaldienstverleners kunnen voor eigen wettelijke en fraudepreventietaken ook zelfstandig verantwoordelijke zijn. Openbare productimport betrekt de gevraagde winkel of afbeeldingshost. Verstrekking aan bevoegde medewerkers, adviseurs of autoriteiten gebeurt alleen wanneer nodig en wettelijk toegestaan of vereist. De provider-, regio- en doorgiftegegevens hieronder moeten worden ingevuld volgens de werkelijke contracten.",
          "L’architecture actuelle utilise Cloudflare pour la diffusion du site et la sécurité ; Supabase pour l’authentification, la base, le stockage privé et les fonctions serveur ; Stripe pour les paiements, abonnements et facturation ; Resend pour les e-mails transactionnels. Leurs rôles dépendent du traitement et du contrat ; les prestataires de paiement peuvent être responsables indépendants pour leurs obligations et la fraude. L’importation concerne le commerçant ou l’hébergeur d’images demandé. Des données peuvent être communiquées au personnel habilité, conseils ou autorités uniquement si nécessaire et légal. Complétez les informations de prestataires, régions et transferts ci-dessous selon les contrats réels.",
          "Die aktuelle Architektur nutzt Cloudflare für Websiteauslieferung und Sicherheit; Supabase für Authentifizierung, Datenbank, privaten Speicher und Backend-Funktionen; Stripe für Zahlungen, Abos und Abrechnung; Resend für Transaktions-E-Mails. Die Rollen hängen von Verarbeitung und Vertrag ab; Zahlungsanbieter können für eigene gesetzliche Pflichten und Betrugsprävention eigenständig verantwortlich sein. Öffentliche Produktimporte beziehen Händler oder Bildhost ein. Daten können an befugte Mitarbeitende, Berater oder Behörden weitergegeben werden, soweit notwendig und rechtlich erlaubt oder vorgeschrieben. Anbieter-, Regions- und Transferangaben unten sind anhand der tatsächlichen Verträge zu ergänzen."
        ]
      },
      {
        "id": "transfers",
        "title": [
          "International transfers",
          "Internationale doorgiften",
          "Transferts internationaux",
          "Internationale Übermittlungen"
        ],
        "body": [
          "Some providers may process data outside the European Economic Area. Where the GDPR requires a transfer safeguard, the applicable adequacy decision or other lawful safeguard (such as standard contractual clauses and necessary additional measures) must be identified for the actual transfer. The verified countries, safeguards and method for obtaining a copy are listed in the completion fields below. Do not infer that every provider stores all data in Belgium or the EEA.",
          "Sommige providers kunnen gegevens buiten de EER verwerken. Wanneer de AVG een doorgiftewaarborg vereist, moet voor de werkelijke doorgifte het toepasselijke adequaatheidsbesluit of een andere wettige waarborg (zoals standaardcontractbepalingen en nodige aanvullende maatregelen) worden geïdentificeerd. De gecontroleerde landen, waarborgen en manier om een kopie te krijgen staan in de invulvelden hieronder. Ga er niet van uit dat elke provider alle gegevens in België of de EER opslaat.",
          "Certains prestataires peuvent traiter des données hors EEE. Lorsque le RGPD exige une garantie de transfert, la décision d’adéquation ou autre garantie licite applicable (clauses contractuelles types et mesures complémentaires nécessaires, par exemple) doit être identifiée pour le transfert réel. Les pays, garanties et moyens d’en obtenir copie figurent dans les champs à compléter ci-dessous. Ne supposez pas que tous les prestataires stockent les données en Belgique ou dans l’EEE.",
          "Einige Anbieter können Daten außerhalb des EWR verarbeiten. Soweit die DSGVO Transfergarantien verlangt, müssen der anwendbare Angemessenheitsbeschluss oder andere rechtmäßige Garantien (etwa Standardvertragsklauseln und notwendige ergänzende Maßnahmen) für die tatsächliche Übermittlung angegeben werden. Geprüfte Länder, Garantien und die Möglichkeit einer Kopie stehen in den Ergänzungsfeldern. Gehe nicht davon aus, dass alle Anbieter sämtliche Daten in Belgien oder im EWR speichern."
        ]
      },
      {
        "id": "retention",
        "title": [
          "Retention and deletion",
          "Bewaring en verwijdering",
          "Conservation et suppression",
          "Speicherung und Löschung"
        ],
        "body": [
          "Account and wardrobe data are needed while you use the corresponding account or feature. You can edit or remove many items and request account deletion through Settings, or contact the operator for assistance. The deletion email token expires after 30 minutes; that is not a guarantee that its database record is deleted immediately. Removing an account does not eliminate records that must be kept for accounting, legal claims or security. Backup expiry, operational-log retention, email retention, quota records and residual local copies require separate verified schedules. Clearing browser data affects only that device and does not delete the cloud account.",
          "Account- en kledingkastgegevens zijn nodig zolang je het account of de functie gebruikt. Je kunt veel items aanpassen of verwijderen en via Instellingen accountverwijdering aanvragen, of de uitbater contacteren. De verwijderingslink vervalt na 30 minuten; dat garandeert niet dat het databaserecord meteen verdwijnt. Accountverwijdering wist geen gegevens die voor boekhouding, rechtsvorderingen of beveiliging bewaard moeten worden. Back-ups, operationele logs, e-mails, quotaregistraties en lokale restkopieën hebben afzonderlijke gecontroleerde bewaarschema’s nodig. Browsergegevens wissen heeft alleen invloed op dat apparaat, niet op het cloudaccount.",
          "Les données du compte et de la garde-robe sont nécessaires pendant l’utilisation correspondante. Vous pouvez modifier ou supprimer de nombreux éléments et demander la suppression du compte dans les paramètres, ou contacter l’exploitant. Le jeton de suppression expire après 30 minutes ; cela ne signifie pas que son enregistrement est immédiatement effacé. La suppression du compte ne supprime pas les données à conserver pour la comptabilité, les droits en justice ou la sécurité. Les sauvegardes, journaux, e-mails, quotas et copies locales exigent des durées vérifiées distinctes. Effacer les données du navigateur n’efface pas le compte cloud.",
          "Konto- und Garderobendaten werden für das entsprechende Konto oder die Funktion benötigt. Viele Einträge kannst du bearbeiten oder löschen und die Kontolöschung in den Einstellungen beantragen oder den Betreiber kontaktieren. Der Löschlink läuft nach 30 Minuten ab; das bedeutet nicht, dass sein Datenbankeintrag sofort gelöscht wird. Gesetzlich oder für Rechtsansprüche bzw. Sicherheit benötigte Daten bleiben gegebenenfalls erhalten. Backups, Betriebsprotokolle, E-Mails, Quotendaten und lokale Restkopien benötigen eigene geprüfte Fristen. Das Löschen von Browserdaten löscht nicht das Cloud-Konto."
        ]
      },
      {
        "id": "profiling",
        "title": [
          "Personalisation and automated suggestions",
          "Personalisatie en automatische suggesties",
          "Personnalisation et suggestions automatisées",
          "Personalisierung und automatisierte Vorschläge"
        ],
        "body": [
          "The style tools compare colours, categories, preferences and wardrobe entries to generate suggestions. Colour-profile answers help select an illustrative palette. This can constitute personalisation or profiling, but the styling recommendations do not themselves make decisions with legal or similarly significant effects on you. They are advisory; you can change your preferences and choose other outfits. We do not present a colour analysis as a medical or biometric identification service.",
          "De stijltools vergelijken kleuren, categorieën, voorkeuren en kledingstukken om suggesties te genereren. Antwoorden over je kleurprofiel helpen een illustratief palet kiezen. Dit kan personalisatie of profilering zijn, maar de stijlsuggesties nemen zelf geen beslissingen met rechtsgevolgen of vergelijkbare aanzienlijke gevolgen. Ze zijn adviserend; je kunt voorkeuren wijzigen en andere outfits kiezen. Kleuranalyse is geen medische dienst of biometrische identificatie.",
          "Les outils comparent couleurs, catégories, préférences et vêtements afin de proposer des tenues. Les réponses du profil couleur aident à choisir une palette illustrative. Cela peut constituer une personnalisation ou un profilage, mais ces suggestions ne prennent pas elles-mêmes de décisions produisant des effets juridiques ou similaires importants. Elles sont indicatives ; vous pouvez modifier vos préférences. L’analyse couleur n’est pas un service médical ni d’identification biométrique.",
          "Die Stilwerkzeuge vergleichen Farben, Kategorien, Vorlieben und Kleidung für Vorschläge. Farbprofilantworten helfen bei der Auswahl einer beispielhaften Palette. Dies kann Personalisierung oder Profiling sein; die Stilvorschläge treffen selbst keine Entscheidungen mit rechtlicher oder ähnlich erheblicher Wirkung. Sie dienen als Orientierung; du kannst Vorlieben ändern. Die Farbanalyse ist kein medizinischer Dienst oder biometrisches Identifikationsverfahren."
        ]
      },
      {
        "id": "rights",
        "title": [
          "Your GDPR rights",
          "Je AVG-rechten",
          "Vos droits RGPD",
          "Deine DSGVO-Rechte"
        ],
        "body": [
          "Subject to the applicable conditions, you can request access, correction, erasure, restriction, portability and object to processing based on legitimate interests. Where processing relies on consent, withdraw it at any time without affecting prior lawful processing. You may complain to the competent supervisory authority, including the Belgian Data Protection Authority, or the authority where you live or work. Contact the operator; proportionate identity verification may be needed. We will respond within one month, with a reasoned extension of up to two further months where legally permitted, and generally without charge.",
          "Onder de toepasselijke voorwaarden kun je inzage, verbetering, wissing, beperking en overdraagbaarheid vragen, en bezwaar maken tegen verwerking op basis van gerechtvaardigd belang. Toestemming kun je altijd intrekken zonder de eerdere rechtmatigheid aan te tasten. Je kunt klacht indienen bij de bevoegde toezichthouder, waaronder de Belgische Gegevensbeschermingsautoriteit of de autoriteit waar je woont of werkt. Contacteer de uitbater; proportionele identiteitscontrole kan nodig zijn. We antwoorden binnen één maand, met een gemotiveerde verlenging van maximaal twee extra maanden wanneer wettelijk toegestaan, en doorgaans kosteloos.",
          "Sous réserve des conditions applicables, vous pouvez demander accès, rectification, effacement, limitation, portabilité et vous opposer aux traitements fondés sur l’intérêt légitime. Retirez votre consentement à tout moment sans affecter la licéité antérieure. Vous pouvez saisir l’autorité compétente, notamment l’Autorité de protection des données belge ou celle de votre résidence ou travail. Contactez l’exploitant ; une vérification d’identité proportionnée peut être nécessaire. Réponse sous un mois, prolongeable de deux mois supplémentaires si la loi le permet et avec motif, généralement gratuitement.",
          "Unter den geltenden Voraussetzungen kannst du Auskunft, Berichtigung, Löschung, Einschränkung, Datenübertragbarkeit und Widerspruch gegen Verarbeitung aufgrund berechtigter Interessen verlangen. Eine Einwilligung kannst du jederzeit ohne Rückwirkung widerrufen. Du kannst dich bei der zuständigen Aufsichtsbehörde beschweren, darunter die belgische Datenschutzbehörde oder die Behörde deines Wohn- oder Arbeitsorts. Kontaktiere den Betreiber; eine verhältnismäßige Identitätsprüfung kann erforderlich sein. Antwort innerhalb eines Monats, bei rechtlich zulässiger begründeter Verlängerung um bis zu zwei weitere Monate, grundsätzlich kostenlos."
        ]
      },
      {
        "id": "children",
        "title": [
          "Younger users and changes",
          "Jongere gebruikers en wijzigingen",
          "Jeunes utilisateurs et modifications",
          "Jüngere Nutzer und Änderungen"
        ],
        "body": [
          "Use by younger users is subject to applicable capacity, consent and parental-authorisation rules. A parent or guardian may contact us about a child’s personal data. We will provide updated information if purposes, providers or other material processing changes. Where law requires new consent, we will request it rather than treating continued use as consent.",
          "Gebruik door jongere gebruikers is onderworpen aan toepasselijke regels over handelingsbekwaamheid, toestemming en ouderlijke machtiging. Een ouder of voogd kan ons contacteren over persoonsgegevens van een kind. We verstrekken aangepaste informatie bij belangrijke wijzigingen in doelen, providers of verwerking. Als nieuwe toestemming wettelijk nodig is, vragen we die in plaats van voortgezet gebruik als toestemming te beschouwen.",
          "L’utilisation par les jeunes est soumise aux règles applicables de capacité, consentement et autorisation parentale. Un parent ou tuteur peut nous contacter au sujet des données d’un enfant. Nous actualiserons les informations lors de changements importants des finalités, prestataires ou traitements. Si un nouveau consentement est requis, nous le demanderons plutôt que de l’inférer de l’utilisation continue.",
          "Die Nutzung durch jüngere Personen unterliegt geltenden Regeln zur Geschäftsfähigkeit, Einwilligung und elterlichen Zustimmung. Eltern oder Sorgeberechtigte können uns zu Daten eines Kindes kontaktieren. Bei wesentlichen Änderungen von Zwecken, Anbietern oder Verarbeitung aktualisieren wir die Informationen. Falls eine neue Einwilligung gesetzlich nötig ist, holen wir sie ein, statt weitere Nutzung als Zustimmung zu werten."
        ]
      }
    ]
  },
  "terms": {
    "title": [
      "Terms and conditions",
      "Algemene voorwaarden",
      "Conditions générales",
      "Allgemeine Geschäftsbedingungen"
    ],
    "intro": [
      "The terms for access to Swatchwell’s digital wardrobe and style tools, including individual Free and Premium accounts.",
      "De voorwaarden voor toegang tot de digitale kledingkast en stijltools van Swatchwell, inclusief individuele gratis- en Premium-accounts.",
      "Les conditions d’accès aux outils de garde-robe et de style de Swatchwell, y compris les comptes individuels gratuits et Premium.",
      "Die Bedingungen für den Zugang zu Swatchwells digitaler Garderobe und Stilwerkzeugen, einschließlich individueller kostenloser und Premium-Konten."
    ],
    "sections": [
      {
        "id": "operator",
        "title": [
          "Contracting party and scope",
          "Contractpartij en toepassingsgebied",
          "Partie contractante et champ d’application",
          "Vertragspartei und Geltungsbereich"
        ],
        "body": [
          "The contract is with the operator identified in the legal notice. These terms apply to the website and available Swatchwell digital services. The privacy policy explains data handling; the subscription and withdrawal policy gives additional terms for paid access. Mandatory consumer protections take precedence over conflicting provisions.",
          "De overeenkomst wordt gesloten met de uitbater in de wettelijke vermeldingen. Deze voorwaarden gelden voor de website en beschikbare digitale diensten van Swatchwell. Het privacybeleid legt gegevensverwerking uit; het abonnements- en herroepingsbeleid geeft aanvullende voorwaarden voor betaalde toegang. Dwingende consumentenbescherming heeft voorrang.",
          "Le contrat est conclu avec l’exploitant identifié dans les mentions légales. Ces conditions s’appliquent au site et aux services numériques disponibles. La politique de confidentialité explique les traitements ; la politique d’abonnement et de rétractation précise l’accès payant. Les protections impératives du consommateur prévalent.",
          "Der Vertrag besteht mit dem im Impressum genannten Betreiber. Diese Bedingungen gelten für Website und verfügbare digitale Swatchwell-Dienste. Die Datenschutzerklärung erläutert die Datenverarbeitung; die Abo- und Widerrufsrichtlinie ergänzt kostenpflichtigen Zugang. Zwingender Verbraucherschutz geht entgegenstehenden Regelungen vor."
        ]
      },
      {
        "id": "service",
        "title": [
          "What the service provides",
          "Wat de dienst aanbiedt",
          "Objet du service",
          "Leistungsumfang"
        ],
        "body": [
          "Swatchwell helps organise clothing, explore personal colours and generate outfit suggestions. Premium currently adds tools for colour combinations, weekly planning, wardrobe insights, travel capsules, shopping checks, style profiles and wear history. It is a digital service, not a clothing retailer, personal stylist appointment or purchase intermediary. Supported product imports are best-effort; availability depends on the retailer. Features and technical requirements are described before purchase.",
          "Swatchwell helpt kleding ordenen, persoonlijke kleuren ontdekken en outfitvoorstellen genereren. Premium voegt momenteel tools toe voor kleurencombinaties, weekplanning, garderobe-inzichten, reisgarderobes, aankoopchecks, stijlprofielen en draaggeschiedenis. Het is een digitale dienst, geen kledingwinkel, afspraak met een stylist of aankooptussenpersoon. Productimport is een inspanningsverbintenis en afhankelijk van de winkel. Functies en technische vereisten worden vóór aankoop beschreven.",
          "Swatchwell aide à organiser les vêtements, explorer les couleurs personnelles et suggérer des tenues. Premium ajoute actuellement les combinaisons de couleurs, planning hebdomadaire, analyses, capsules de voyage, vérification d’achats, profils de style et historique. C’est un service numérique, pas un magasin, un rendez-vous de styliste ni un intermédiaire d’achat. L’importation dépend du commerçant et n’est pas garantie. Les fonctions et exigences techniques sont décrites avant l’achat.",
          "Swatchwell hilft bei der Kleiderorganisation, Farberkundung und Outfitvorschlägen. Premium ergänzt derzeit Farbkombinationen, Wochenplanung, Garderobenanalysen, Reisekapseln, Einkaufschecks, Stilprofile und Trageverlauf. Es ist ein digitaler Dienst, kein Bekleidungsgeschäft, Stylisten-Termin oder Kaufvermittler. Produktimporte erfolgen nach Möglichkeit und hängen vom Händler ab. Funktionen und technische Anforderungen werden vor dem Kauf beschrieben."
        ]
      },
      {
        "id": "account",
        "title": [
          "Account eligibility and security",
          "Accountvoorwaarden en beveiliging",
          "Conditions de compte et sécurité",
          "Kontovoraussetzungen und Sicherheit"
        ],
        "body": [
          "Provide accurate information and keep credentials confidential. Report suspected unauthorised use promptly. You must have the legal capacity to enter the relevant agreement; where local law requires a parent or guardian to consent or contract on your behalf, obtain that authorisation. An individual account is for the account holder. You are responsible for your own conduct, not for unauthorised activity that is not attributable to you under applicable law.",
          "Geef correcte gegevens op en houd aanmeldgegevens vertrouwelijk. Meld vermoedelijk ongeoorloofd gebruik snel. Je moet handelingsbekwaam zijn voor de overeenkomst; wanneer de wet ouderlijke of voogdijtoestemming of vertegenwoordiging vereist, zorg daarvoor. Een individueel account is bestemd voor de accounthouder. Je bent verantwoordelijk voor je eigen gedrag, niet voor ongeoorloofde activiteiten die volgens toepasselijk recht niet aan jou toerekenbaar zijn.",
          "Fournissez des informations exactes et protégez vos identifiants. Signalez rapidement toute utilisation non autorisée suspectée. Vous devez avoir la capacité de conclure le contrat ; obtenez l’autorisation ou la représentation d’un parent ou tuteur si la loi l’exige. Un compte individuel est destiné à son titulaire. Vous êtes responsable de votre conduite, pas des activités non autorisées qui ne vous sont pas imputables en droit.",
          "Mache richtige Angaben und halte Zugangsdaten geheim. Melde vermuteten unbefugten Gebrauch unverzüglich. Du musst für den Vertrag geschäftsfähig sein; soweit gesetzlich erforderlich, hole Zustimmung oder Vertretung durch Eltern oder Sorgeberechtigte ein. Ein Einzelkonto ist für seinen Inhaber bestimmt. Du haftest für eigenes Verhalten, nicht für unbefugte Handlungen, die dir nach geltendem Recht nicht zurechenbar sind."
        ]
      },
      {
        "id": "content",
        "title": [
          "Your content and intellectual property",
          "Jouw inhoud en intellectuele eigendom",
          "Vos contenus et propriété intellectuelle",
          "Deine Inhalte und geistiges Eigentum"
        ],
        "body": [
          "You retain rights you hold in the content you upload. You grant the operator a limited, non-exclusive permission to store, process and display that content only as needed to provide and secure the requested service, including through contracted providers. This does not transfer ownership or grant a general advertising licence. You must have the rights or permissions necessary to upload photos and product material. Swatchwell’s software, branding and original illustrations remain protected; ordinary use of the service is permitted under these terms.",
          "Je behoudt de rechten die je op geüploade inhoud hebt. Je geeft de uitbater een beperkte, niet-exclusieve toestemming om die inhoud op te slaan, verwerken en weergeven voor zover nodig om de gevraagde dienst te leveren en beveiligen, ook via gecontracteerde providers. Dit draagt geen eigendom over en geeft geen algemene reclametoestemming. Je moet de nodige rechten of toestemmingen hebben voor foto’s en productmateriaal. Software, merk en originele illustraties van Swatchwell blijven beschermd; normaal gebruik volgens deze voorwaarden is toegestaan.",
          "Vous conservez les droits détenus sur vos contenus. Vous accordez une autorisation limitée et non exclusive de les stocker, traiter et afficher uniquement pour fournir et sécuriser le service demandé, y compris via des prestataires contractuels. Aucun transfert de propriété ni licence publicitaire générale. Vous devez disposer des droits nécessaires sur les photos et matériaux produits. Le logiciel, la marque et les illustrations originales restent protégés ; l’utilisation normale du service est autorisée.",
          "Du behältst deine Rechte an hochgeladenen Inhalten. Du erteilst eine begrenzte, nicht ausschließliche Erlaubnis zur Speicherung, Verarbeitung und Anzeige, soweit zur Bereitstellung und Sicherung des angeforderten Dienstes nötig, auch über vertragliche Anbieter. Kein Eigentumsübergang und keine allgemeine Werbelizenz. Du benötigst die erforderlichen Rechte an Fotos und Produktmaterial. Software, Marke und eigene Illustrationen bleiben geschützt; gewöhnliche Nutzung nach diesen Bedingungen ist gestattet."
        ]
      },
      {
        "id": "advice",
        "title": [
          "Suggestions and third-party products",
          "Suggesties en externe producten",
          "Suggestions et produits tiers",
          "Vorschläge und Drittprodukte"
        ],
        "body": [
          "Style scores, palettes and outfit ideas are interpretive guidance. Colours on screens, real fabrics and fit can differ. Recommendations do not guarantee appearance, purchase value, suitability or a particular result. Verify imported names, colours, images, prices and other details before relying on them. Retailer purchases are separate contracts with those retailers and subject to their own terms; Swatchwell does not sell the imported garments.",
          "Stijlscores, paletten en outfitideeën zijn interpretatief advies. Schermkleuren, echte stoffen en pasvorm kunnen verschillen. Suggesties garanderen geen uiterlijk, aankoopwaarde, geschiktheid of bepaald resultaat. Controleer geïmporteerde namen, kleuren, afbeeldingen, prijzen en andere details. Winkelaankopen zijn afzonderlijke overeenkomsten met de winkel volgens diens voorwaarden; Swatchwell verkoopt de geïmporteerde kleding niet.",
          "Les scores, palettes et idées sont des conseils interprétatifs. Écrans, tissus et coupe peuvent différer. Les suggestions ne garantissent pas l’apparence, la valeur d’achat, l’adéquation ou un résultat précis. Vérifiez noms, couleurs, images, prix et autres détails importés. Les achats marchands relèvent de contrats distincts avec les commerçants ; Swatchwell ne vend pas les vêtements importés.",
          "Stilbewertungen, Paletten und Outfitideen sind interpretierende Empfehlungen. Bildschirmfarben, Stoffe und Passform können abweichen. Vorschläge garantieren weder Aussehen noch Kaufwert, Eignung oder ein bestimmtes Ergebnis. Prüfe importierte Namen, Farben, Bilder, Preise und weitere Angaben. Händlerkäufe sind separate Verträge mit deren Bedingungen; Swatchwell verkauft die importierten Kleidungsstücke nicht."
        ]
      },
      {
        "id": "access",
        "title": [
          "Technical requirements and availability",
          "Technische vereisten en beschikbaarheid",
          "Exigences techniques et disponibilité",
          "Technische Anforderungen und Verfügbarkeit"
        ],
        "body": [
          "The web service requires a compatible modern browser, internet access and, for account features, a verified sign-in and functional device storage. Some functions depend on third-party services. We may maintain, update or repair the service and apply proportionate security and usage limits. We do not promise uninterrupted operation, but this does not limit statutory conformity, security-update or remedy obligations. No paid app-store subscription is offered merely because a mobile client exists.",
          "De webdienst vereist een compatibele moderne browser, internet en voor accountfuncties een geverifieerde aanmelding en functionele apparaatopslag. Sommige functies hangen af van derden. We kunnen de dienst onderhouden, bijwerken of herstellen en proportionele beveiligings- en gebruikslimieten hanteren. We beloven geen ononderbroken werking; dit beperkt de wettelijke conformiteits-, beveiligingsupdate- of herstelverplichtingen niet. Het bestaan van een mobiele client betekent niet dat een betaald appstoreabonnement wordt aangeboden.",
          "Le service web exige un navigateur moderne compatible, Internet et, pour les fonctions du compte, une connexion vérifiée et un stockage local fonctionnel. Certaines fonctions dépendent de tiers. Nous pouvons entretenir, mettre à jour ou réparer le service et appliquer des limites proportionnées. Nous ne promettons pas un fonctionnement ininterrompu, sans limiter les obligations légales de conformité, mises à jour de sécurité et recours. L’existence d’un client mobile ne signifie pas qu’un abonnement payant via une boutique d’applications est proposé.",
          "Der Webdienst benötigt einen kompatiblen modernen Browser, Internet und für Kontofunktionen verifizierte Anmeldung sowie funktionalen Gerätespeicher. Einige Funktionen hängen von Drittanbietern ab. Wir können warten, aktualisieren, reparieren und verhältnismäßige Sicherheits- und Nutzungslimits anwenden. Wir versprechen keinen unterbrechungsfreien Betrieb; gesetzliche Konformitäts-, Sicherheitsupdate- und Abhilfepflichten bleiben unberührt. Ein mobiler Client allein bedeutet kein kostenpflichtiges App-Store-Abo."
        ]
      },
      {
        "id": "consumer",
        "title": [
          "Consumer conformity and remedies",
          "Wettelijke conformiteit en rechtsmiddelen",
          "Conformité légale et recours",
          "Gesetzliche Vertragsmäßigkeit und Abhilfe"
        ],
        "body": [
          "If you are a consumer, the statutory conformity protections for digital services apply where required. For continuous paid supply, the service must conform throughout the contractual supply period, including required updates. If it does not, contact support; you may have a right to free restoration of conformity within a reasonable time, and where the legal conditions are met, a price reduction or termination and refund. These rights also apply to relevant free digital-service contracts where the law covers them.",
          "Als consument heb je waar wettelijk voorzien recht op conformiteit van digitale diensten. Bij continue betaalde levering moet de dienst tijdens de contractuele leveringsperiode conform zijn, inclusief verplichte updates. Contacteer support bij een gebrek; je kunt recht hebben op kosteloos conform maken binnen redelijke termijn en, onder de wettelijke voorwaarden, prijsvermindering of ontbinding met terugbetaling. Deze rechten gelden ook voor relevante gratis digitale overeenkomsten die onder de wet vallen.",
          "En tant que consommateur, vous bénéficiez des garanties légales de conformité des services numériques lorsque la loi les prévoit. En fourniture payante continue, le service doit être conforme pendant la durée contractuelle, mises à jour requises comprises. En cas de défaut, contactez l’assistance ; vous pouvez avoir droit à la mise en conformité gratuite dans un délai raisonnable et, sous les conditions légales, à une réduction de prix ou résolution et remboursement. Ces droits concernent aussi les contrats gratuits couverts par la loi.",
          "Als Verbraucher gelten die gesetzlichen Konformitätsrechte für digitale Dienste, soweit gesetzlich vorgesehen. Bei fortlaufender entgeltlicher Bereitstellung muss der Dienst während der Vertragsdauer vertragsgemäß sein, einschließlich erforderlicher Updates. Bei Mängeln kontaktiere den Support; du kannst Anspruch auf kostenlose Herstellung der Vertragsmäßigkeit in angemessener Frist sowie unter gesetzlichen Voraussetzungen auf Preisminderung oder Vertragsbeendigung mit Erstattung haben. Dies gilt auch für erfasste unentgeltliche digitale Verträge."
        ]
      },
      {
        "id": "changes",
        "title": [
          "Changes, suspension and ending access",
          "Wijzigingen, schorsing en beëindiging",
          "Modifications, suspension et fin d’accès",
          "Änderungen, Sperrung und Beendigung"
        ],
        "body": [
          "We may make necessary technical, security and legal changes. Material changes to the contractual service require a valid reason, appropriate notice and any termination or other rights required by law; a price increase is not applied retroactively. Serious or repeated abuse may justify proportionate restrictions or suspension, with reasons and an opportunity to contact support unless security or law prevents this. You may stop using Free and request deletion. Cancelling Premium renewal is different from deleting your account; see the subscription policy.",
          "We kunnen noodzakelijke technische, veiligheids- en wettelijke wijzigingen uitvoeren. Wezenlijke wijzigingen aan de contractuele dienst vereisen een geldige reden, passende kennisgeving en de wettelijk vereiste beëindigings- of andere rechten; prijsverhogingen gelden niet retroactief. Ernstig of herhaald misbruik kan proportionele beperkingen of schorsing rechtvaardigen, met redenen en mogelijkheid tot supportcontact tenzij veiligheid of wet dit verhindert. Je kunt Free niet meer gebruiken en verwijdering aanvragen. Premium-opzegging verschilt van accountverwijdering; zie het abonnementsbeleid.",
          "Nous pouvons effectuer les modifications techniques, de sécurité et légales nécessaires. Les modifications importantes du service contractuel exigent un motif valable, une information appropriée et les droits de résiliation ou autres requis par la loi ; une hausse de prix n’est pas rétroactive. Un abus grave ou répété peut justifier une restriction proportionnée, avec motifs et possibilité de contacter l’assistance sauf obstacle légal ou de sécurité. Vous pouvez arrêter Free et demander la suppression. Résilier Premium est distinct de supprimer le compte ; consultez la politique d’abonnement.",
          "Notwendige technische, Sicherheits- und gesetzliche Änderungen sind möglich. Wesentliche Änderungen der Vertragsleistung erfordern einen triftigen Grund, angemessene Mitteilung und gesetzlich erforderliche Kündigungs- oder andere Rechte; Preiserhöhungen gelten nicht rückwirkend. Schwerer oder wiederholter Missbrauch kann verhältnismäßige Einschränkungen rechtfertigen, mit Gründen und Supportmöglichkeit, soweit Sicherheit oder Recht nicht entgegenstehen. Du kannst Free nicht mehr nutzen und Löschung beantragen. Premium-Kündigung ist nicht Kontolöschung; siehe Abo-Richtlinie."
        ]
      },
      {
        "id": "liability",
        "title": [
          "Responsibility and mandatory rights",
          "Aansprakelijkheid en dwingende rechten",
          "Responsabilité et droits impératifs",
          "Haftung und zwingende Rechte"
        ],
        "body": [
          "Each party is responsible for its obligations under applicable law. Advisory styling results and independently operated retailer sites are not guarantees of a particular outcome, but nothing in these terms excludes liability that cannot lawfully be excluded, including mandatory consumer remedies and liability for intentional wrongdoing or other non-excludable harm. No provision requires a consumer to waive statutory rights.",
          "Elke partij is verantwoordelijk voor haar verplichtingen volgens het toepasselijke recht. Stijladvies en onafhankelijke winkelsites garanderen geen bepaald resultaat, maar niets sluit aansprakelijkheid uit die wettelijk niet mag worden uitgesloten, waaronder dwingende consumentenrechten en aansprakelijkheid voor opzettelijk wangedrag of andere niet-uitsluitbare schade. Geen bepaling verplicht een consument wettelijke rechten op te geven.",
          "Chaque partie répond de ses obligations selon le droit applicable. Les conseils de style et sites marchands indépendants ne garantissent aucun résultat précis, mais rien n’exclut une responsabilité qui ne peut légalement être écartée, notamment les recours impératifs et la responsabilité pour faute intentionnelle ou autre dommage non excluable. Aucune clause n’impose au consommateur de renoncer à ses droits légaux.",
          "Jede Partei ist nach geltendem Recht für ihre Pflichten verantwortlich. Stilberatung und unabhängige Händlerseiten garantieren kein bestimmtes Ergebnis, doch nichts schließt gesetzlich nicht ausschließbare Haftung aus, einschließlich zwingender Verbraucherrechte sowie Haftung für vorsätzliches Verhalten oder andere nicht ausschließbare Schäden. Keine Bestimmung verlangt den Verzicht auf gesetzliche Rechte."
        ]
      },
      {
        "id": "law",
        "title": [
          "Complaints, law and disputes",
          "Klachten, recht en geschillen",
          "Réclamations, droit et litiges",
          "Beschwerden, Recht und Streitigkeiten"
        ],
        "body": [
          "Contact the operator first with your account or contract reference and a description of the issue. Belgian law is intended to govern these terms without depriving consumers of mandatory protections of their habitual residence. You may use competent consumer dispute-resolution services, including the Belgian Consumer Mediation Service where eligible, or the courts with jurisdiction under applicable law. No exclusive jurisdiction clause restricts consumer rights.",
          "Contacteer eerst de uitbater met je account- of contractreferentie en omschrijving van het probleem. Belgisch recht is bedoeld als toepasselijk recht zonder consumenten de dwingende bescherming van hun gewone verblijfplaats te ontnemen. Je kunt terecht bij bevoegde consumentengeschilleninstanties, waaronder de Belgische Consumentenombudsdienst indien bevoegd, of de volgens de wet bevoegde rechtbanken. Geen exclusief forum beperkt consumentenrechten.",
          "Contactez d’abord l’exploitant avec la référence du compte ou contrat et la description du problème. Le droit belge est destiné à régir ces conditions sans priver le consommateur des protections impératives de sa résidence habituelle. Vous pouvez saisir les services compétents de règlement des litiges, notamment le Service de Médiation pour le Consommateur belge si compétent, ou les tribunaux compétents selon la loi. Aucune clause de compétence exclusive ne restreint vos droits.",
          "Kontaktiere zunächst den Betreiber mit Konto- oder Vertragsreferenz und Problembeschreibung. Belgisches Recht soll gelten, ohne Verbraucher zwingender Schutzvorschriften ihres gewöhnlichen Aufenthalts zu berauben. Zuständige Verbraucherschlichtungsstellen, darunter gegebenenfalls der belgische Verbraucherschlichtungsdienst, oder gesetzlich zuständige Gerichte stehen offen. Kein ausschließlicher Gerichtsstand beschränkt Verbraucherrechte."
        ]
      }
    ]
  },
  "cookies": {
    "title": [
      "Cookie and device storage policy",
      "Cookie- en opslagbeleid",
      "Politique cookies et stockage local",
      "Cookie- und Gerätespeicher-Richtlinie"
    ],
    "intro": [
      "Information about cookies, browser storage and similar technologies used to deliver Swatchwell’s requested features.",
      "Informatie over cookies, browseropslag en gelijkaardige technologieën voor de gevraagde Swatchwell-functies.",
      "Informations sur les cookies, le stockage du navigateur et les technologies similaires nécessaires aux fonctionnalités demandées.",
      "Informationen zu Cookies, Browserspeicher und ähnlichen Technologien für die angeforderten Swatchwell-Funktionen."
    ],
    "sections": [
      {
        "id": "what",
        "title": [
          "What device storage means",
          "Wat apparaatopslag betekent",
          "Qu’est-ce que le stockage local ?",
          "Was Gerätespeicher bedeutet"
        ],
        "body": [
          "Cookies are small values placed on a device. Local storage, IndexedDB and mobile app storage can store information without using traditional cookies. Belgian rules on reading or writing device information can also apply to these technologies. This policy distinguishes requested functionality from optional tracking.",
          "Cookies zijn kleine waarden op een apparaat. Local storage, IndexedDB en mobiele appopslag kunnen gegevens bewaren zonder klassieke cookies. Belgische regels over lezen en schrijven op apparaten kunnen ook daarvoor gelden. Dit beleid onderscheidt gevraagde functionaliteit van optionele tracking.",
          "Les cookies sont de petites valeurs stockées sur l’appareil. Local storage, IndexedDB et stockage mobile peuvent conserver des informations sans cookies classiques. Les règles belges de lecture ou écriture sur les appareils s’appliquent aussi à ces technologies. Cette politique distingue fonctionnalités demandées et suivi facultatif.",
          "Cookies sind kleine auf dem Gerät gespeicherte Werte. Local Storage, IndexedDB und mobiler App-Speicher können Informationen ohne klassische Cookies speichern. Belgische Regeln zum Lesen und Schreiben auf Geräten können auch hierfür gelten. Die Richtlinie unterscheidet gewünschte Funktionen und optionales Tracking."
        ]
      },
      {
        "id": "auth",
        "title": [
          "Sign-in and security storage",
          "Aanmeld- en beveiligingsopslag",
          "Stockage de connexion et sécurité",
          "Anmelde- und Sicherheitsspeicher"
        ],
        "body": [
          "Supabase authentication can store a session and refresh token (browser key commonly beginning sb- and ending -auth-token) and temporary PKCE verification information. This keeps a requested session active and allows verification or recovery. The web client uses persistent browser storage; native clients use AsyncStorage where configured. Tokens expire or refresh according to the authentication configuration; stored session information may remain until sign-out or local removal. The effective expiry and cleanup configuration must be verified before publication.",
          "Supabase-authenticatie kan een sessie- en vernieuwingstoken bewaren (browsersleutel doorgaans beginnend met sb- en eindigend op -auth-token) en tijdelijke PKCE-verificatiegegevens. Dit houdt een gevraagde sessie actief en ondersteunt verificatie of herstel. De webclient gebruikt persistente browseropslag; native clients gebruiken AsyncStorage waar ingesteld. Tokens verlopen of vernieuwen volgens de authenticatie-instellingen; opgeslagen sessiegegevens kunnen tot afmelden of lokaal wissen blijven. De werkelijke verval- en opruiminstellingen moeten vóór publicatie worden gecontroleerd.",
          "L’authentification Supabase peut stocker session, jeton de renouvellement (clé généralement préfixée sb- et suffixée -auth-token) et informations PKCE temporaires. Cela maintient la session demandée et permet vérification ou récupération. Le client web utilise un stockage persistant ; les clients natifs AsyncStorage si configuré. Les jetons expirent ou se renouvellent selon la configuration ; les données locales peuvent subsister jusqu’à déconnexion ou effacement. Vérifiez la durée réelle et le nettoyage avant publication.",
          "Supabase-Authentifizierung kann Sitzungs- und Aktualisierungstokens speichern (Browserschlüssel meist mit sb- am Anfang und -auth-token am Ende) sowie temporäre PKCE-Daten. Dies erhält die gewünschte Sitzung und ermöglicht Verifizierung oder Wiederherstellung. Web nutzt persistenten Browserspeicher; native Clients gegebenenfalls AsyncStorage. Tokens laufen ab oder werden nach Konfiguration erneuert; lokale Sitzungsdaten können bis Abmeldung oder Löschung verbleiben. Tatsächliche Ablauf- und Bereinigungsregeln müssen vor Veröffentlichung geprüft werden."
        ]
      },
      {
        "id": "language",
        "title": [
          "Language preference",
          "Taalvoorkeur",
          "Préférence linguistique",
          "Spracheinstellung"
        ],
        "body": [
          "The web key swatchwell-language-preference stores a language you select, so it can be restored on a later visit. It persists until changed or cleared; the code does not currently set an automatic expiry. The retention and necessity of this preference should be reviewed and limited to the requested convenience.",
          "De websleutel swatchwell-language-preference bewaart de taal die je kiest, zodat die bij een volgend bezoek terugkomt. De sleutel blijft tot wijziging of wissen; de code stelt momenteel geen automatische vervaldatum in. Bewaring en noodzakelijkheid moeten worden getoetst en beperkt tot het gevraagde gebruiksgemak.",
          "La clé web swatchwell-language-preference conserve la langue choisie pour la restituer lors d’une visite ultérieure. Elle persiste jusqu’à modification ou effacement ; le code ne fixe pas d’expiration automatique. Sa durée et sa nécessité doivent être vérifiées et limitées à la commodité demandée.",
          "Der Webschlüssel swatchwell-language-preference speichert die von dir gewählte Sprache für spätere Besuche. Er bleibt bis Änderung oder Löschung bestehen; derzeit gibt es keinen automatischen Ablauf. Dauer und Notwendigkeit sind zu prüfen und auf den gewünschten Komfort zu begrenzen."
        ]
      },
      {
        "id": "wardrobe",
        "title": [
          "Wardrobe cache and app storage",
          "Kledingkastcache en appopslag",
          "Cache de garde-robe et stockage",
          "Garderoben-Cache und App-Speicher"
        ],
        "body": [
          "Wardrobe functions may use local browser storage for legacy garment entries (swatchwell-wardrobe-items), favourites (swatchwell-saved-outfits), migration markers (swatchwell-style-data-migrated-v1) and IndexedDB database swatchwell-wardrobe, store photos, for cached garment images. Other account-scoped feature or preference values may be stored locally. These support requested functions or migration, not an advertising profile. Local values can persist until the application removes them or you clear site data. The mobile client may also use local app storage. Confirm the full key inventory and retention for each version before release.",
          "Kledingkastfuncties kunnen lokale browseropslag gebruiken voor oudere kledinggegevens (swatchwell-wardrobe-items), favorieten (swatchwell-saved-outfits), migratiemarkeringen (swatchwell-style-data-migrated-v1) en de IndexedDB-database swatchwell-wardrobe, store photos, voor kledingfotocache. Andere accountgebonden functie- of voorkeurswaarden kunnen lokaal worden bewaard. Ze ondersteunen gevraagde functies of migratie, geen advertentieprofiel. Lokale waarden kunnen blijven tot de app ze verwijdert of je sitegegevens wist. De mobiele client kan appopslag gebruiken. Controleer vóór release alle sleutels en termijnen per versie.",
          "La garde-robe peut utiliser le stockage local pour anciens vêtements (swatchwell-wardrobe-items), favoris (swatchwell-saved-outfits), marqueurs de migration (swatchwell-style-data-migrated-v1) et la base IndexedDB swatchwell-wardrobe, magasin photos, pour le cache d’images. D’autres valeurs de compte ou préférences peuvent être locales. Elles servent aux fonctions demandées ou à la migration, pas à un profil publicitaire. Elles peuvent persister jusqu’à suppression par l’application ou effacement du site. Le client mobile peut aussi utiliser un stockage local. Vérifiez l’inventaire complet et les durées de chaque version.",
          "Garderobenfunktionen können lokale Altbestände (swatchwell-wardrobe-items), Favoriten (swatchwell-saved-outfits), Migrationsmarker (swatchwell-style-data-migrated-v1) und die IndexedDB-Datenbank swatchwell-wardrobe, Speicher photos, für Bildcache nutzen. Weitere kontobezogene Funktions- oder Präferenzwerte können lokal gespeichert sein. Sie dienen angeforderten Funktionen oder Migration, nicht einem Werbeprofil. Werte können bis App-Löschung oder Bereinigung der Website-Daten verbleiben. Mobile Clients können lokalen App-Speicher verwenden. Vollständiges Inventar und Fristen je Version vor Release prüfen."
        ]
      },
      {
        "id": "thirdparty",
        "title": [
          "Third-party technologies",
          "Technologie van derden",
          "Technologies de tiers",
          "Drittanbieter-Technologien"
        ],
        "body": [
          "Cloudflare may use security mechanisms associated with delivering the site. Stripe Checkout and its billing portal are separate payment interfaces and may use their own device technologies. Retailers you visit directly operate their own sites. The deployed configuration must be checked for actual provider keys, purposes and expiry; do not assume that a cookie described by a provider is enabled on Swatchwell.",
          "Cloudflare kan beveiligingstechnologie gebruiken bij websitelevering. Stripe Checkout en het facturatieportaal zijn aparte betaalinterfaces en kunnen eigen apparaattechnologie gebruiken. Winkels die je rechtstreeks bezoekt beheren hun eigen websites. De productieconfiguratie moet op werkelijke providersleutels, doelen en verval worden gecontroleerd; een door een provider beschreven cookie is niet noodzakelijk bij Swatchwell actief.",
          "Cloudflare peut utiliser des mécanismes de sécurité liés à la diffusion du site. Stripe Checkout et le portail sont des interfaces de paiement distinctes pouvant utiliser leurs propres technologies. Les commerçants visités directement exploitent leurs sites. Vérifiez la configuration déployée pour les clés, finalités et durées effectives ; un cookie décrit par un prestataire n’est pas forcément actif sur Swatchwell.",
          "Cloudflare kann Sicherheitsmechanismen zur Websiteauslieferung nutzen. Stripe Checkout und Abrechnungsportal sind getrennte Zahlungsoberflächen mit möglichen eigenen Technologien. Direkt besuchte Händler betreiben eigene Websites. Die Produktivkonfiguration muss auf tatsächliche Anbieterschlüssel, Zwecke und Ablauf geprüft werden; ein vom Anbieter beschriebener Cookie ist nicht zwangsläufig bei Swatchwell aktiv."
        ]
      },
      {
        "id": "choices",
        "title": [
          "Optional tracking and your choices",
          "Optionele tracking en je keuzes",
          "Suivi facultatif et vos choix",
          "Optionales Tracking und deine Wahl"
        ],
        "body": [
          "The reviewed web source does not deliberately include an advertising or analytics tag. This is not a completed audit of deployed provider settings. Only strictly necessary storage may be used without consent when the legal exemption applies; otherwise obtain prior, freely given, specific consent. If optional analytics or marketing technologies are introduced, they must remain off until consent, and refusal and withdrawal must be as easy as acceptance. You can sign out and clear cookies or site data in your browser or app settings; this may remove preferences or local-only data and interrupt sign-in. It does not erase cloud records. Contact the operator with questions.",
          "De gecontroleerde webbron bevat geen bewust toegevoegde advertentie- of analyticstag. Dit is geen volledige audit van productieproviders. Alleen strikt noodzakelijke opslag mag zonder toestemming wanneer de wettelijke uitzondering geldt; anders is voorafgaande, vrije en specifieke toestemming nodig. Bij optionele analytics of marketing blijven die uit tot toestemming, en weigeren of intrekken moet even eenvoudig zijn als aanvaarden. Meld je af en wis cookies of sitegegevens via browser- of appinstellingen; dit kan voorkeuren of enkel lokaal bewaarde gegevens wissen en de sessie beëindigen. Cloudrecords worden niet gewist. Contacteer de uitbater bij vragen.",
          "Le code web examiné n’intègre pas volontairement de balise publicitaire ou analytique. Cela ne remplace pas un audit des réglages déployés. Seul le stockage strictement nécessaire bénéficie d’une dispense lorsque les conditions légales sont remplies ; sinon un consentement préalable, libre et spécifique est nécessaire. Tout futur suivi facultatif reste désactivé avant consentement ; refuser ou retirer doit être aussi simple qu’accepter. Déconnectez-vous et effacez cookies ou données du site dans le navigateur ou l’application ; cela peut supprimer préférences et données uniquement locales et interrompre la connexion, sans effacer le cloud. Contactez l’exploitant.",
          "Der geprüfte Webcode enthält absichtlich keine Werbe- oder Analyse-Tags. Dies ersetzt kein Audit der Produktiveinstellungen. Nur strikt notwendiger Speicher darf bei gesetzlicher Ausnahme ohne Einwilligung genutzt werden; andernfalls ist vorherige freie, spezifische Einwilligung erforderlich. Künftiges optionales Tracking bleibt bis zur Zustimmung deaktiviert; Ablehnung und Widerruf müssen genauso einfach sein wie Zustimmung. Melde dich ab und lösche Cookies oder Website-Daten im Browser oder in der App; dadurch können Vorlieben und rein lokale Daten verloren gehen und die Sitzung enden, nicht aber Cloud-Daten gelöscht werden. Kontaktiere den Betreiber."
        ]
      }
    ]
  },
  "subscription": {
    "title": [
      "Subscription, cancellation and withdrawal policy",
      "Abonnements-, opzeggings- en herroepingsbeleid",
      "Politique d’abonnement, résiliation et rétractation",
      "Abo-, Kündigungs- und Widerrufsrichtlinie"
    ],
    "intro": [
      "How Premium billing works, how to stop renewal and how to exercise your consumer rights, including the right of withdrawal.",
      "Hoe Premium-facturatie werkt, hoe je verlenging stopt en hoe je je consumentenrechten uitoefent, inclusief herroeping.",
      "Fonctionnement de Premium, arrêt du renouvellement et exercice de vos droits, notamment la rétractation.",
      "Wie Premium-Abrechnung funktioniert, wie du Verlängerung stoppst und Verbraucherrechte einschließlich Widerruf ausübst."
    ],
    "sections": [
      {
        "id": "price",
        "title": [
          "Price, contract and renewal",
          "Prijs, overeenkomst en verlenging",
          "Prix, contrat et renouvellement",
          "Preis, Vertrag und Verlängerung"
        ],
        "body": [
          "Free does not require a paid subscription. The advertised individual Premium price is currently €2.99 per month. Before a binding purchase, the checkout must show the total recurring amount, applicable taxes, billing interval, payment obligation and terms. Premium is a monthly recurring subscription until cancelled, with payment handled by Stripe. A purchase confirmation and contract information must be supplied on a durable medium. No price increase applies retroactively; any future change follows the contract and mandatory notice and cancellation rights.",
          "Free vereist geen betaald abonnement. De geadverteerde individuele Premium-prijs is momenteel €2,99 per maand. Vóór een bindende aankoop moet checkout het totale terugkerende bedrag, toepasselijke belastingen, facturatieperiode, betalingsverplichting en voorwaarden tonen. Premium is een maandelijks terugkerend abonnement tot opzegging, met betaling via Stripe. Aankoopbevestiging en contractinformatie moeten op een duurzame gegevensdrager worden verstrekt. Prijsverhogingen gelden niet retroactief; toekomstige wijzigingen volgen de overeenkomst en dwingende kennisgevings- en opzeggingsrechten.",
          "Free n’exige aucun abonnement payant. Le prix Premium individuel annoncé est actuellement de 2,99 € par mois. Avant un achat contraignant, le paiement doit afficher le montant récurrent total, les taxes applicables, l’intervalle, l’obligation de payer et les conditions. Premium est renouvelé mensuellement jusqu’à résiliation ; Stripe traite les paiements. La confirmation et les informations contractuelles doivent être fournies sur support durable. Aucune hausse rétroactive ; les changements futurs respectent le contrat et les droits impératifs d’information et de résiliation.",
          "Free erfordert kein kostenpflichtiges Abo. Der beworbene Einzelpreis für Premium beträgt derzeit 2,99 € pro Monat. Vor einem verbindlichen Kauf muss der Checkout den Gesamtbetrag, anwendbare Steuern, Abrechnungsintervall, Zahlungspflicht und Bedingungen anzeigen. Premium verlängert sich monatlich bis zur Kündigung; Stripe verarbeitet Zahlungen. Bestätigung und Vertragsinformationen sind auf einem dauerhaften Datenträger bereitzustellen. Keine rückwirkenden Preiserhöhungen; künftige Änderungen folgen Vertrag und zwingenden Mitteilungs- und Kündigungsrechten."
        ]
      },
      {
        "id": "access",
        "title": [
          "Activation and payment problems",
          "Activering en betaalproblemen",
          "Activation et problèmes de paiement",
          "Aktivierung und Zahlungsprobleme"
        ],
        "body": [
          "Premium access is linked to your verified account and subscription status. If payment succeeds but access is missing, contact support with the account email and transaction reference. A failed payment may interrupt Premium after the applicable retry or grace period; you can update payment details via the billing portal. Any restriction must respect the agreement and law. We do not promise a particular retry or grace period here until the production configuration is verified.",
          "Premium-toegang is gekoppeld aan je geverifieerde account en abonnementsstatus. Als betaling slaagt maar toegang ontbreekt, contacteer support met accountmail en transactiereferentie. Mislukte betaling kan Premium na de toepasselijke retry- of respijtperiode onderbreken; je kunt betaalgegevens aanpassen via het facturatieportaal. Beperkingen moeten overeenkomst en wet respecteren. We beloven hier geen specifieke retry- of respijtperiode zolang de productieconfiguratie niet is gecontroleerd.",
          "L’accès Premium est lié au compte vérifié et au statut de l’abonnement. Si le paiement réussit sans accès, contactez l’assistance avec l’e-mail du compte et la référence. Un échec peut interrompre Premium après la période de relance ou de grâce applicable ; modifiez vos coordonnées via le portail. Toute restriction respecte contrat et loi. Aucune durée précise de relance ou de grâce n’est promise avant vérification de la configuration.",
          "Premium-Zugang hängt vom verifizierten Konto und Abostatus ab. Bei erfolgreicher Zahlung ohne Zugang kontaktiere den Support mit Konto-E-Mail und Transaktionsreferenz. Fehlgeschlagene Zahlung kann Premium nach anwendbarer Wiederholungs- oder Kulanzfrist unterbrechen; aktualisiere Zahlungsdaten im Portal. Einschränkungen müssen Vertrag und Recht entsprechen. Eine bestimmte Frist wird hier vor Prüfung der Produktivkonfiguration nicht zugesagt."
        ]
      },
      {
        "id": "cancel",
        "title": [
          "Stop automatic renewal",
          "Automatische verlenging stopzetten",
          "Arrêter le renouvellement automatique",
          "Automatische Verlängerung stoppen"
        ],
        "body": [
          "Sign in, open Settings and choose the subscription management option to open the Stripe billing portal. Follow the cancellation steps and keep the confirmation; if the portal is unavailable, contact the operator before renewal. Ordinary cancellation is intended to stop the next renewal, with access continuing for the already paid period unless another lawful cancellation or refund applies. It is not the same as statutory withdrawal, and it does not delete your wardrobe or account.",
          "Meld je aan, open Instellingen en kies abonnementsbeheer om het Stripe-portaal te openen. Volg de opzeggingsstappen en bewaar de bevestiging; contacteer de uitbater vóór verlenging als het portaal niet beschikbaar is. Gewone opzegging stopt in beginsel de volgende verlenging, met toegang tijdens de betaalde periode tenzij een andere wettelijke beëindiging of terugbetaling geldt. Dit is niet hetzelfde als wettelijke herroeping en wist je kledingkast of account niet.",
          "Connectez-vous, ouvrez les paramètres puis la gestion de l’abonnement pour accéder au portail Stripe. Suivez les étapes et conservez la confirmation ; si le portail est indisponible, contactez l’exploitant avant renouvellement. La résiliation ordinaire vise à empêcher le prochain renouvellement, avec accès pendant la période payée sauf autre droit légal. Elle se distingue de la rétractation légale et ne supprime pas la garde-robe ni le compte.",
          "Melde dich an, öffne Einstellungen und die Aboverwaltung im Stripe-Portal. Folge den Kündigungsschritten und bewahre die Bestätigung auf; bei Nichtverfügbarkeit kontaktiere den Betreiber vor Verlängerung. Ordentliche Kündigung soll die nächste Verlängerung stoppen, mit Zugang für den bezahlten Zeitraum, sofern kein anderes gesetzliches Recht greift. Sie ist nicht gleich Widerruf und löscht weder Garderobe noch Konto."
        ]
      },
      {
        "id": "withdraw",
        "title": [
          "14-day right of withdrawal",
          "Herroepingsrecht van 14 dagen",
          "Droit de rétractation de 14 jours",
          "14-tägiges Widerrufsrecht"
        ],
        "body": [
          "If you are a consumer concluding a distance contract for this digital service, you generally have 14 calendar days from conclusion of the contract to withdraw without giving a reason. If you did not receive the legally required withdrawal information, the statutory period may be extended. Sending a clear withdrawal statement before the period expires is sufficient. Starting a continuing subscription does not by itself extinguish the withdrawal right. Any exception or loss of the right requires the specific legal conditions to be met.",
          "Als consument die op afstand een overeenkomst sluit voor deze digitale dienst heb je in beginsel 14 kalenderdagen vanaf de sluiting om zonder reden te herroepen. Bij ontbrekende wettelijk verplichte herroepingsinformatie kan de termijn worden verlengd. Een duidelijke verklaring vóór het verstrijken van de termijn volstaat. Het starten van een doorlopend abonnement doet het recht niet vanzelf vervallen. Uitzondering of verlies vereist de specifieke wettelijke voorwaarden.",
          "En tant que consommateur concluant à distance un contrat pour ce service numérique, vous disposez généralement de 14 jours calendaires dès la conclusion pour vous rétracter sans motif. En l’absence d’informations légalement requises, le délai peut être prolongé. Il suffit d’envoyer une déclaration claire avant expiration. Le démarrage d’un abonnement continu ne fait pas perdre automatiquement ce droit. Toute exception ou perte suppose les conditions légales spécifiques.",
          "Als Verbraucher eines Fernabsatzvertrags über diesen digitalen Dienst hast du grundsätzlich 14 Kalendertage ab Vertragsschluss für einen Widerruf ohne Begründung. Fehlen gesetzlich vorgeschriebene Informationen, kann die Frist verlängert sein. Eine eindeutige Erklärung vor Fristablauf genügt. Der Beginn eines laufenden Abos beseitigt das Recht nicht automatisch. Ausnahmen oder Verlust setzen die besonderen gesetzlichen Voraussetzungen voraus."
        ]
      },
      {
        "id": "exercise",
        "title": [
          "How to withdraw",
          "Hoe je herroept",
          "Comment se rétracter",
          "Wie du widerrufst"
        ],
        "body": [
          "Send an unequivocal statement to the operator using the contact details below. The model form in the next section is optional. For contracts concluded through an online interface, the required online withdrawal function must also be prominently available throughout the statutory period, with a confirmation step and prompt acknowledgement on a durable medium containing your statement and submission date/time. The actual online function and its location must be implemented and verified before these terms are released; a normal subscription cancellation or email link alone does not replace it.",
          "Stuur een ondubbelzinnige verklaring naar de uitbater via de contactgegevens hieronder. Het modelformulier in de volgende sectie is optioneel. Bij overeenkomsten via een online interface moet ook de verplichte online herroepingsfunctie opvallend beschikbaar zijn gedurende de wettelijke termijn, met bevestigingsstap en snelle ontvangstbevestiging op duurzame drager met verklaring en datum/tijd. De werkelijke functie en locatie moeten vóór vrijgave worden geïmplementeerd en getest; gewone abonnementsopzegging of alleen een e-maillink vervangt ze niet.",
          "Adressez une déclaration sans ambiguïté à l’exploitant via les coordonnées ci-dessous. Le formulaire modèle suivant est facultatif. Pour les contrats conclus par interface en ligne, la fonction de rétractation obligatoire doit également être accessible de façon visible pendant le délai légal, avec confirmation puis accusé rapide sur support durable contenant la déclaration et date/heure. La fonction et son emplacement doivent être implémentés et vérifiés avant publication ; une résiliation ordinaire ou un simple lien e-mail ne la remplace pas.",
          "Sende eine eindeutige Erklärung an den Betreiber über die Kontaktdaten unten. Das folgende Musterformular ist freiwillig. Bei Verträgen über Online-Oberflächen muss die vorgeschriebene Widerrufsfunktion während der gesetzlichen Frist gut sichtbar verfügbar sein, mit Bestätigung und unverzüglicher Eingangsbestätigung auf dauerhaftem Datenträger samt Erklärung und Datum/Uhrzeit. Funktion und Standort müssen vor Veröffentlichung implementiert und geprüft werden; eine normale Kündigung oder bloßer E-Mail-Link ersetzt sie nicht."
        ]
      },
      {
        "id": "form",
        "title": [
          "Model withdrawal form",
          "Modelformulier voor herroeping",
          "Formulaire type de rétractation",
          "Muster-Widerrufsformular"
        ],
        "body": [
          "To: the operator named below.\nI/We hereby notify you that I/we withdraw from my/our contract for the provision of Swatchwell Premium.\nOrdered on / contract concluded on: …\nName of consumer(s): …\nAddress of consumer(s): …\nAccount email or contract reference (to help identify the contract): …\nSignature of consumer(s), only if submitted on paper: …\nDate: …\nDelete alternatives as appropriate.",
          "Aan: de hieronder vermelde uitbater.\nIk/Wij deel/delen u hierbij mede dat ik/wij mijn/onze overeenkomst betreffende de levering van Swatchwell Premium herroep(en).\nBesteld op / overeenkomst gesloten op: …\nNaam consument(en): …\nAdres consument(en): …\nAccountmail of contractreferentie (om de overeenkomst te identificeren): …\nHandtekening consument(en), alleen bij papieren indiening: …\nDatum: …\nSchrap wat niet past.",
          "À l’attention de : l’exploitant identifié ci-dessous.\nJe/Nous vous notifie/notifions ma/notre rétractation du contrat portant sur la fourniture de Swatchwell Premium.\nCommandé le / contrat conclu le : …\nNom du/des consommateur(s) : …\nAdresse du/des consommateur(s) : …\nE-mail du compte ou référence du contrat (pour identification) : …\nSignature du/des consommateur(s), uniquement sur papier : …\nDate : …\nRayez les mentions inutiles.",
          "An: den nachstehend genannten Betreiber.\nHiermit widerrufe(n) ich/wir den von mir/uns abgeschlossenen Vertrag über die Erbringung von Swatchwell Premium.\nBestellt am / Vertragsschluss am: …\nName des/der Verbraucher(s): …\nAnschrift des/der Verbraucher(s): …\nKonto-E-Mail oder Vertragsreferenz (zur Zuordnung): …\nUnterschrift des/der Verbraucher(s), nur bei Mitteilung auf Papier: …\nDatum: …\nUnzutreffendes streichen."
        ]
      },
      {
        "id": "refund",
        "title": [
          "Refunds and early service performance",
          "Terugbetalingen en vroege uitvoering",
          "Remboursements et exécution anticipée",
          "Erstattungen und vorzeitige Leistung"
        ],
        "body": [
          "For a valid statutory withdrawal we will refund amounts due without undue delay and no later than 14 days after receiving your withdrawal, using the original payment method unless you expressly agree otherwise without extra fees. If you expressly requested performance during the withdrawal period and the statutory information and other conditions are met, a lawful proportionate amount for service supplied before withdrawal may be payable; otherwise no such deduction is due. Outside withdrawal, ordinary cancellation does not automatically entitle you to a prorated refund of an already paid period, but mandatory remedies, billing errors and other statutory refund rights remain unaffected. Contact us for duplicate or incorrect charges.",
          "Bij geldige wettelijke herroeping betalen we verschuldigde bedragen onverwijld en uiterlijk 14 dagen na ontvangst terug, via het oorspronkelijke betaalmiddel tenzij je uitdrukkelijk anders instemt zonder extra kosten. Als je uitdrukkelijk vroeg om uitvoering tijdens de herroepingstermijn en de wettelijke informatie en overige voorwaarden zijn vervuld, kan een wettig evenredig bedrag voor reeds geleverde dienst verschuldigd zijn; anders is die inhouding niet verschuldigd. Buiten herroeping geeft gewone opzegging niet automatisch recht op een pro-rata-terugbetaling van een betaalde periode; dwingende rechtsmiddelen, facturatiefouten en andere wettelijke terugbetalingsrechten blijven gelden. Contacteer ons bij dubbele of foutieve afschrijvingen.",
          "En cas de rétractation valable, nous remboursons les sommes dues sans retard et au plus tard 14 jours après réception, par le moyen de paiement initial sauf accord exprès différent sans frais. Si vous avez expressément demandé l’exécution pendant le délai et que les conditions légales et d’information sont remplies, un montant proportionnel licite peut être dû pour le service déjà fourni ; sinon aucune retenue de ce type. Hors rétractation, la résiliation ordinaire ne donne pas automatiquement droit à un remboursement prorata, sans préjudice des recours impératifs, erreurs de facturation et autres remboursements légaux. Contactez-nous pour les débits doubles ou erronés.",
          "Bei wirksamem gesetzlichem Widerruf erstatten wir geschuldete Beträge unverzüglich, spätestens 14 Tage nach Eingang, mit dem ursprünglichen Zahlungsmittel, sofern du nicht ausdrücklich kostenfrei anderes vereinbarst. Bei ausdrücklich gewünschter Leistung während der Widerrufsfrist und erfüllten gesetzlichen Informations- und sonstigen Bedingungen kann ein zulässiger anteiliger Betrag für erbrachte Leistungen fällig sein; andernfalls kein solcher Abzug. Außerhalb des Widerrufs begründet ordentliche Kündigung nicht automatisch anteilige Erstattung bereits bezahlter Zeit; zwingende Abhilfe, Abrechnungsfehler und sonstige gesetzliche Erstattungsrechte bleiben unberührt. Melde doppelte oder falsche Abbuchungen."
        ]
      },
      {
        "id": "deletion",
        "title": [
          "Account deletion and billing",
          "Accountverwijdering en facturatie",
          "Suppression du compte et facturation",
          "Kontolöschung und Abrechnung"
        ],
        "body": [
          "Account deletion is separate from withdrawal and ordinary cancellation. If you intend to end a paid subscription, stop renewal in Settings or contact support and retain confirmation before deleting your account. If deletion is requested while a subscription is active, contact the operator if you do not receive confirmation that billing has ended. Statutory data rights and refund or termination rights are not conditional on keeping an account.",
          "Accountverwijdering staat los van herroeping en gewone opzegging. Wil je een betaald abonnement beëindigen, stop dan verlenging via Instellingen of contacteer support en bewaar bevestiging vóór verwijdering. Vraag je verwijdering aan met actief abonnement, contacteer de uitbater als je geen bevestiging van stopgezette facturatie ontvangt. Wettelijke gegevensrechten en rechten op terugbetaling of beëindiging zijn niet afhankelijk van het behoud van een account.",
          "La suppression du compte est distincte de la rétractation et de la résiliation. Pour mettre fin à un abonnement payant, arrêtez le renouvellement dans les paramètres ou contactez l’assistance et conservez la confirmation avant suppression. Si vous demandez la suppression avec un abonnement actif, contactez l’exploitant en l’absence de confirmation de fin de facturation. Les droits légaux relatifs aux données, remboursement et résiliation ne dépendent pas du maintien d’un compte.",
          "Kontolöschung ist von Widerruf und ordentlicher Kündigung getrennt. Beende für ein kostenpflichtiges Abo die Verlängerung in den Einstellungen oder kontaktiere den Support und bewahre die Bestätigung vor Löschung auf. Bei Löschantrag mit aktivem Abo kontaktiere den Betreiber, falls keine Bestätigung der Abrechnungsbeendigung vorliegt. Gesetzliche Daten-, Erstattungs- und Beendigungsrechte setzen kein fortbestehendes Konto voraus."
        ]
      }
    ]
  },
  "acceptable": {
    "title": [
      "Acceptable use policy",
      "Beleid voor aanvaardbaar gebruik",
      "Politique d’utilisation acceptable",
      "Richtlinie zur zulässigen Nutzung"
    ],
    "intro": [
      "Practical rules for using Swatchwell safely, respecting other people and using public product information responsibly.",
      "Praktische regels om Swatchwell veilig te gebruiken, anderen te respecteren en verantwoord met openbare productinformatie om te gaan.",
      "Règles pratiques pour utiliser Swatchwell en sécurité, respecter autrui et utiliser les informations produits de façon responsable.",
      "Praktische Regeln zur sicheren Nutzung, zum Respekt anderer und zum verantwortungsvollen Umgang mit öffentlichen Produktinformationen."
    ],
    "sections": [
      {
        "id": "normal",
        "title": [
          "Permitted use",
          "Toegestaan gebruik",
          "Utilisation autorisée",
          "Zulässige Nutzung"
        ],
        "body": [
          "Use Swatchwell’s individual-account tools for lawful wardrobe organisation, styling and planning. Use your own account, accurate information and content you have permission to use. Ordinary use, legal interoperability and responsible security research within applicable law are not prohibited.",
          "Gebruik Swatchwells individuele accounttools voor rechtmatig kledingkastbeheer, stijl en planning. Gebruik je eigen account, correcte informatie en inhoud waarvoor je toestemming hebt. Normaal gebruik, wettelijke interoperabiliteit en verantwoord beveiligingsonderzoek binnen de wet zijn niet verboden.",
          "Utilisez les outils individuels pour l’organisation, le style et la planification licites. Utilisez votre compte, des informations exactes et des contenus autorisés. L’utilisation normale, l’interopérabilité légale et la recherche de sécurité responsable dans le cadre légal ne sont pas interdites.",
          "Nutze Einzelkontofunktionen zur rechtmäßigen Garderobenorganisation, Stilberatung und Planung. Nutze dein Konto, korrekte Angaben und erlaubte Inhalte. Gewöhnliche Nutzung, rechtmäßige Interoperabilität und verantwortungsvolle Sicherheitsforschung im gesetzlichen Rahmen sind nicht untersagt."
        ]
      },
      {
        "id": "content",
        "title": [
          "Content and other people's rights",
          "Inhoud en rechten van anderen",
          "Contenus et droits d’autrui",
          "Inhalte und Rechte anderer"
        ],
        "body": [
          "Do not upload unlawful material, malicious files, private information obtained without authorisation, or material infringing privacy, image or intellectual-property rights. Do not impersonate others, harass people or distribute harmful content through the service. Only import public product information you are lawfully permitted to use; retailers’ ownership of images and trademarks is not transferred by import.",
          "Upload geen onwettig materiaal, schadelijke bestanden, ongeoorloofd verkregen privé-informatie of materiaal dat privacy-, portret- of intellectuele-eigendomsrechten schendt. Doe je niet voor als iemand anders, intimideer niemand en verspreid geen schadelijke inhoud via de dienst. Importeer alleen openbare productinformatie die je rechtmatig mag gebruiken; eigendom van winkelbeelden of merken gaat niet over door import.",
          "N’importez pas de contenus illicites, fichiers malveillants, informations privées obtenues sans autorisation ou contenus portant atteinte à la vie privée, au droit à l’image ou à la propriété intellectuelle. N’usurpez pas d’identité, ne harcelez pas et ne diffusez pas de contenus nuisibles. Importez uniquement des informations publiques dont l’usage est licite ; les droits sur images et marques des commerçants ne sont pas transférés.",
          "Lade keine rechtswidrigen Inhalte, Schadsoftware, unbefugt erlangte private Informationen oder Material hoch, das Datenschutz-, Bild- oder Schutzrechte verletzt. Gib dich nicht als andere aus, belästige niemanden und verbreite keine schädlichen Inhalte. Importiere nur rechtmäßig nutzbare öffentliche Produktinformationen; Rechte an Händlerbildern und Marken gehen nicht durch Import über."
        ]
      },
      {
        "id": "security",
        "title": [
          "Security and fair use",
          "Beveiliging en fair use",
          "Sécurité et usage raisonnable",
          "Sicherheit und faire Nutzung"
        ],
        "body": [
          "Do not attempt unauthorised access to another account, bypass access controls or import limits, submit private or internal-network URLs, run disruptive automated requests, exploit payment systems, compromise service availability or knowingly introduce malicious code. Rate limits and supported-retailer restrictions protect the service and third parties. Report suspected vulnerabilities privately through the operator contact and do not access or disclose another user’s data.",
          "Probeer geen ongeoorloofde toegang tot andere accounts, omzeil geen toegangs- of importlimieten, verstuur geen privé- of interne netwerk-URL’s, voer geen verstorende automatische verzoeken uit, misbruik geen betaalsystemen en breng beschikbaarheid niet in gevaar of voeg bewust schadelijke code toe. Limieten en winkelrestricties beschermen de dienst en derden. Meld vermoedelijke kwetsbaarheden privé via de uitbater en bekijk of deel geen gegevens van anderen.",
          "Ne tentez pas d’accéder sans autorisation à un autre compte, de contourner contrôles ou limites, d’envoyer des URL privées ou internes, d’exécuter des requêtes automatisées perturbatrices, d’exploiter les paiements, de compromettre la disponibilité ou d’introduire du code malveillant. Les limites protègent le service et les tiers. Signalez les vulnérabilités en privé à l’exploitant sans accéder ni divulguer les données d’autrui.",
          "Versuche keinen unbefugten Kontozugriff, umgehe keine Zugriffs- oder Importlimits, sende keine privaten oder internen Netzwerk-URLs, führe keine störenden automatisierten Anfragen aus, missbrauche keine Zahlungssysteme, gefährde nicht die Verfügbarkeit und füge nicht wissentlich Schadcode ein. Limits schützen Dienst und Dritte. Melde vermutete Schwachstellen vertraulich dem Betreiber und greife nicht auf fremde Daten zu oder veröffentliche sie."
        ]
      },
      {
        "id": "enforcement",
        "title": [
          "Reports and proportionate enforcement",
          "Meldingen en proportionele handhaving",
          "Signalements et mesures proportionnées",
          "Meldungen und verhältnismäßige Maßnahmen"
        ],
        "body": [
          "Report violations or rights concerns to the operator, identifying the relevant content or conduct and providing enough context for review. We may investigate, restrict unlawful content or suspend access where justified. Measures must be proportionate, with reasons and a way to challenge or seek clarification where lawful and practicable. Mandatory consumer and data-protection rights remain unaffected.",
          "Meld schendingen of rechtenkwesties aan de uitbater met de betreffende inhoud of gedraging en voldoende context. We kunnen onderzoeken, onwettige inhoud beperken of toegang schorsen wanneer gerechtvaardigd. Maatregelen moeten proportioneel zijn, met redenen en een mogelijkheid tot bezwaar of verduidelijking waar wettelijk en praktisch mogelijk. Dwingende consumenten- en privacyrechten blijven gelden.",
          "Signalez les violations ou atteintes aux droits à l’exploitant, en identifiant le contenu ou comportement et en fournissant suffisamment de contexte. Nous pouvons enquêter, restreindre le contenu illicite ou suspendre l’accès si justifié. Les mesures doivent être proportionnées, motivées et contestables lorsque légalement et pratiquement possible. Les droits impératifs du consommateur et des données restent inchangés.",
          "Melde Verstöße oder Rechteverletzungen dem Betreiber mit betroffenem Inhalt oder Verhalten und ausreichendem Kontext. Wir können untersuchen, rechtswidrige Inhalte einschränken oder Zugang bei Rechtfertigung sperren. Maßnahmen müssen verhältnismäßig und begründet sein, mit Widerspruchs- oder Klärungsmöglichkeit, soweit rechtlich und praktisch möglich. Zwingende Verbraucher- und Datenschutzrechte bleiben unberührt."
        ]
      }
    ]
  },
  "notice": {
    "title": [
      "Legal notice and contact",
      "Wettelijke vermeldingen en contact",
      "Mentions légales et contact",
      "Impressum und Kontakt"
    ],
    "intro": [
      "Identification of the service operator and the contact information for account, billing, privacy and legal requests.",
      "Identificatie van de uitbater en contactgegevens voor account-, facturatie-, privacy- en juridische verzoeken.",
      "Identification de l’exploitant et coordonnées pour les demandes de compte, facturation, confidentialité et juridiques.",
      "Identifikation des Betreibers und Kontaktdaten für Konto-, Abrechnungs-, Datenschutz- und Rechtsanfragen."
    ],
    "sections": [
      {
        "id": "identity",
        "title": [
          "Service and contracting operator",
          "Dienst en contracterende uitbater",
          "Service et exploitant contractant",
          "Dienst und Vertragspartner"
        ],
        "body": [
          "Swatchwell is the service name. The legal operator, establishment address, registration and tax details are provided in the operator information below. Swatchwell is a digital wardrobe and styling service, not a seller of physical garments. The operator is responsible for the service and consumer contract; payment and infrastructure providers do not replace the operator.",
          "Swatchwell is de dienstnaam. De juridische uitbater, vestigingsadres, registratie- en fiscale gegevens staan hieronder. Swatchwell is een digitale kledingkast- en stijldienst, geen verkoper van fysieke kleding. De uitbater is verantwoordelijk voor dienst en consumentenovereenkomst; betaal- en infrastructuurproviders vervangen de uitbater niet.",
          "Swatchwell est le nom du service. L’exploitant légal, adresse, enregistrement et informations fiscales figurent ci-dessous. Swatchwell est un service numérique de garde-robe et style, pas un vendeur de vêtements physiques. L’exploitant est responsable du service et contrat ; les prestataires de paiement et infrastructure ne le remplacent pas.",
          "Swatchwell ist der Dienstname. Rechtlicher Betreiber, Niederlassungsanschrift, Register- und Steuerangaben stehen unten. Swatchwell ist ein digitaler Garderoben- und Stildienst, kein Verkäufer physischer Kleidung. Der Betreiber ist für Dienst und Verbrauchervertrag verantwortlich; Zahlungs- und Infrastrukturanbieter ersetzen ihn nicht."
        ]
      },
      {
        "id": "support",
        "title": [
          "Support and complaints",
          "Support en klachten",
          "Assistance et réclamations",
          "Support und Beschwerden"
        ],
        "body": [
          "For account support, billing, cancellation, privacy rights or content complaints, contact the operator using the listed email or telephone. Include only the information needed to identify your request, such as your account email or invoice reference. Never provide a password, full payment-card number or email verification token. If a consumer complaint cannot be resolved, the applicable consumer mediation service and competent courts remain available.",
          "Gebruik het vermelde e-mailadres of telefoonnummer voor accountsupport, facturatie, opzegging, privacyrechten of inhoudsklachten. Geef alleen nodige gegevens, zoals accountmail of factuurreferentie. Geef nooit wachtwoord, volledig kaartnummer of verificatietoken. Bij onopgeloste consumentenklachten blijven de toepasselijke ombudsdienst en bevoegde rechtbanken beschikbaar.",
          "Pour le compte, facturation, résiliation, droits de confidentialité ou plaintes, utilisez l’e-mail ou le téléphone indiqués. Fournissez seulement les informations nécessaires, comme l’e-mail du compte ou la référence de facture. Ne communiquez jamais mot de passe, numéro de carte complet ou jeton. En cas de litige non résolu, la médiation compétente et les tribunaux restent accessibles.",
          "Für Konto, Abrechnung, Kündigung, Datenschutzrechte oder Beschwerden nutze E-Mail oder Telefon unten. Gib nur erforderliche Informationen an, etwa Konto-E-Mail oder Rechnungsreferenz. Gib niemals Passwort, vollständige Kartennummer oder Bestätigungstoken weiter. Bei ungelösten Verbraucherbeschwerden bleiben zuständige Schlichtung und Gerichte verfügbar."
        ]
      },
      {
        "id": "third",
        "title": [
          "Third-party names and links",
          "Merken en links van derden",
          "Marques et liens tiers",
          "Drittmarken und Links"
        ],
        "body": [
          "Third-party retailer names, product data and trademarks identify the relevant source. Their inclusion does not imply endorsement, partnership or transfer of intellectual-property rights. External sites are governed by their own notices and terms. For rights or accessibility concerns relating to Swatchwell, contact the operator.",
          "Winkelnamen, productgegevens en merken van derden identificeren de bron. Vermelding impliceert geen aanbeveling, samenwerking of overdracht van rechten. Externe sites hebben eigen voorwaarden en verklaringen. Contacteer de uitbater bij rechten- of toegankelijkheidsproblemen met Swatchwell.",
          "Les noms, données produits et marques tiers identifient la source. Leur mention n’implique ni approbation, ni partenariat, ni transfert de droits. Les sites externes ont leurs propres conditions et mentions. Contactez l’exploitant pour les questions de droits ou d’accessibilité concernant Swatchwell.",
          "Händlernamen, Produktdaten und Drittmarken kennzeichnen Quellen. Ihre Nennung bedeutet weder Empfehlung noch Partnerschaft oder Rechteübertragung. Externe Seiten unterliegen eigenen Hinweisen und Bedingungen. Kontaktiere den Betreiber bei Rechte- oder Barrierefreiheitsfragen zu Swatchwell."
        ]
      }
    ]
  }
} as const satisfies Record<LegalKind,Document>;
const indices: Record<Language,number>={en:0,nl:1,fr:2,de:3};
export function localized(row:Localized,language:Language):string{return row[indices[language]];}
export function legalKindForPage(page:Page):LegalKind|null{return LEGAL_LINKS.find(link=>link.page===page)?.kind??null;}
export function getLegalDocument(kind:LegalKind,language:Language){
  const document=documents[kind];
  return {title:localized(document.title,language),intro:localized(document.intro,language),sections:document.sections.map(section=>({id:section.id,title:localized(section.title,language),body:localized(section.body,language)}))};
}
