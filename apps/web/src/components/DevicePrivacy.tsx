import {useEffect,useRef} from "react";
import {useI18n} from "../lib/i18n";
import "./DevicePrivacy.css";

const copy={
 en:{title:"Cookies and device storage",body:"We use necessary storage for sign-in and the features you request. Advertising and analytics are disabled. You may allow us to remember your selected interface language on this device for up to 180 days, or use only necessary storage.",reject:"Necessary only",accept:"Remember language",settings:"Cookie settings",policy:"Cookie and storage policy",close:"Close",current:"Current choice:",essential:"Necessary only",preferences:"Remember language"},
 nl:{title:"Cookies en apparaatopslag",body:"We gebruiken noodzakelijke opslag voor aanmelden en de functies die je vraagt. Advertenties en analytics zijn uitgeschakeld. Je kunt toestaan dat we je gekozen interfacetaal maximaal 180 dagen op dit apparaat onthouden, of alleen noodzakelijke opslag gebruiken.",reject:"Alleen noodzakelijk",accept:"Taal onthouden",settings:"Cookie-instellingen",policy:"Cookie- en opslagbeleid",close:"Sluiten",current:"Huidige keuze:",essential:"Alleen noodzakelijk",preferences:"Taal onthouden"},
 fr:{title:"Cookies et stockage local",body:"Nous utilisons le stockage nécessaire à la connexion et aux fonctionnalités demandées. La publicité et les analyses sont désactivées. Vous pouvez autoriser la mémorisation de la langue choisie sur cet appareil pendant 180 jours maximum, ou utiliser uniquement le stockage nécessaire.",reject:"Nécessaire uniquement",accept:"Mémoriser la langue",settings:"Paramètres des cookies",policy:"Politique cookies et stockage",close:"Fermer",current:"Choix actuel :",essential:"Nécessaire uniquement",preferences:"Mémoriser la langue"},
 de:{title:"Cookies und Gerätespeicher",body:"Wir verwenden notwendigen Speicher für Anmeldung und angeforderte Funktionen. Werbung und Analysen sind deaktiviert. Du kannst die gewählte Oberflächensprache bis zu 180 Tage auf diesem Gerät speichern lassen oder nur notwendigen Speicher verwenden.",reject:"Nur notwendig",accept:"Sprache merken",settings:"Cookie-Einstellungen",policy:"Cookie- und Speicherrichtlinie",close:"Schließen",current:"Aktuelle Auswahl:",essential:"Nur notwendig",preferences:"Sprache merken"},
} as const;
export function PrivacySettingsLink(){
 const {language,openPrivacySettings}=useI18n();
 return <button type="button" className="device-privacy-link" onClick={openPrivacySettings}>{copy[language].settings}</button>;
}
export function DevicePrivacy(){
 const {language,privacyChoice,privacySettingsOpen,choosePrivacy,closePrivacySettings}=useI18n();
 const c=copy[language],heading=useRef<HTMLHeadingElement>(null);
 // Never overlay an anonymous legal declaration or account-recovery form.
 const sensitive=typeof window!=="undefined"&&/^\/(?:withdraw|auth|account-deletion|forgot-password)(?:\/|$)/.test(window.location.pathname);
 const visible=privacySettingsOpen||(privacyChoice===null&&!sensitive);
 useEffect(()=>{if(privacySettingsOpen)heading.current?.focus();},[privacySettingsOpen]);
 if(!visible)return null;
 return <section className="device-privacy" role="region" aria-labelledby="device-privacy-title">
   <div className="device-privacy-heading"><h2 id="device-privacy-title" ref={heading} tabIndex={-1}>{c.title}</h2>
   {privacySettingsOpen&&<button type="button" className="device-privacy-close" onClick={closePrivacySettings} aria-label={c.close}>×</button>}</div>
   <p>{c.body}</p>
   {privacyChoice&&<p className="device-privacy-current">{c.current} {c[privacyChoice]}</p>}
   <div className="device-privacy-actions">
     <button type="button" onClick={()=>choosePrivacy("essential")}>{c.reject}</button>
     <button type="button" onClick={()=>choosePrivacy("preferences")}>{c.accept}</button>
   </div>
   <a href="/cookies">{c.policy}</a>
 </section>;
}
