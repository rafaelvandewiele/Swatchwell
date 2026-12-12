import { SwatchSelect } from "../../components/SwatchSelect";
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { verifiedAccountToken, confirmedDeletionOwner } from '@swatchwell/shared'
import { supabase, accountDataClient } from '../../lib/supabase'
import { clearScopedWardrobePhotoCache } from '../../lib/wardrobe-photos'
import { useI18n, type Language } from '../../lib/i18n'
import './SettingsPage.css'
import BillingSettings from './BillingSettings'
import {profilePatch,profileSettings,type ProfileSettings} from './profile-settings'

const copy = {
  en: { title:'Settings', intro:'Manage your personal details and account.', profile:'Personal details', first:'First name', last:'Surname', language:'Preferred language', save:'Save changes', saving:'Saving…', saved:'Your settings have been saved.', deleteTitle:'Delete account', deleteText:'Request a confirmation email to permanently delete your account and associated personal data. This cannot be undone.', deleteButton:'Send confirmation email', sent:'If your account is eligible, a confirmation email has been sent to your account address.', confirmTitle:'Confirm account deletion', confirmText:'This will permanently delete your account and its associated data.', confirmButton:'Permanently delete my account', done:'Your account has been deleted.', error:'Something went wrong. Please try again.', signIn:'Sign in to manage your settings.' },
  nl: { title:'Instellingen', intro:'Beheer je persoonlijke gegevens en account.', profile:'Persoonlijke gegevens', first:'Voornaam', last:'Achternaam', language:'Voorkeurstaal', save:'Wijzigingen opslaan', saving:'Opslaan…', saved:'Je instellingen zijn opgeslagen.', deleteTitle:'Account verwijderen', deleteText:'Vraag een bevestigingsmail aan om je account en bijbehorende persoonsgegevens definitief te verwijderen. Dit kan niet ongedaan worden gemaakt.', deleteButton:'Bevestigingsmail versturen', sent:'Als je account hiervoor in aanmerking komt, is een bevestigingsmail naar je accountadres verstuurd.', confirmTitle:'Accountverwijdering bevestigen', confirmText:'Je account en bijbehorende gegevens worden definitief verwijderd.', confirmButton:'Mijn account definitief verwijderen', done:'Je account is verwijderd.', error:'Er is iets misgegaan. Probeer het opnieuw.', signIn:'Meld je aan om je instellingen te beheren.' },
  fr: { title:'Paramètres', intro:'Gérez vos informations personnelles et votre compte.', profile:'Informations personnelles', first:'Prénom', last:'Nom', language:'Langue préférée', save:'Enregistrer', saving:'Enregistrement…', saved:'Vos paramètres ont été enregistrés.', deleteTitle:'Supprimer le compte', deleteText:'Demandez un e-mail de confirmation pour supprimer définitivement votre compte et les données personnelles associées. Cette action est irréversible.', deleteButton:'Envoyer l’e-mail de confirmation', sent:'Si votre compte est éligible, un e-mail de confirmation a été envoyé à votre adresse.', confirmTitle:'Confirmer la suppression', confirmText:'Votre compte et les données associées seront définitivement supprimés.', confirmButton:'Supprimer définitivement mon compte', done:'Votre compte a été supprimé.', error:'Une erreur est survenue. Veuillez réessayer.', signIn:'Connectez-vous pour gérer vos paramètres.' },
  de: { title:'Einstellungen', intro:'Verwalte deine persönlichen Daten und dein Konto.', profile:'Persönliche Daten', first:'Vorname', last:'Nachname', language:'Bevorzugte Sprache', save:'Änderungen speichern', saving:'Speichern…', saved:'Deine Einstellungen wurden gespeichert.', deleteTitle:'Konto löschen', deleteText:'Fordere eine Bestätigungs-E-Mail an, um dein Konto und die zugehörigen personenbezogenen Daten dauerhaft zu löschen. Dieser Vorgang kann nicht rückgängig gemacht werden.', deleteButton:'Bestätigungs-E-Mail senden', sent:'Falls dein Konto dafür infrage kommt, wurde eine Bestätigungs-E-Mail an deine Konto-Adresse gesendet.', confirmTitle:'Kontolöschung bestätigen', confirmText:'Dein Konto und die zugehörigen Daten werden dauerhaft gelöscht.', confirmButton:'Mein Konto endgültig löschen', done:'Dein Konto wurde gelöscht.', error:'Etwas ist schiefgelaufen. Bitte versuche es erneut.', signIn:'Melde dich an, um deine Einstellungen zu verwalten.' },
} satisfies Record<Language, Record<string,string>>

const billingWarning:Record<Language,string>={
  en:'Confirmation requests permanent account deletion and termination of any verified recurring subscription. Billing must be resolved before deletion can complete. Some records may be retained by law; withdrawal and refund rights remain unaffected.',
  nl:'Met je bevestiging vraag je definitieve accountverwijdering en beëindiging van een eventueel geverifieerd doorlopend abonnement. Facturatie moet zijn afgehandeld voordat de verwijdering kan worden voltooid. Wettelijk verplichte gegevens kunnen bewaard blijven; herroepings- en terugbetalingsrechten blijven gelden.',
  fr:'La confirmation demande la suppression définitive du compte et la résiliation de tout abonnement récurrent vérifié. La facturation doit être réglée avant la fin de la suppression. Certaines données peuvent être conservées légalement ; les droits de rétractation et de remboursement restent applicables.',
  de:'Die Bestätigung beantragt die endgültige Kontolöschung und Beendigung eines etwaigen verifizierten laufenden Abos. Die Abrechnung muss vor Abschluss der Löschung geklärt sein. Gesetzlich erforderliche Daten können aufbewahrt werden; Widerrufs- und Erstattungsrechte bleiben bestehen.',
}
const profileLoadingText:Record<Language,string>={en:'Loading account settings…',nl:'Accountinstellingen laden…',fr:'Chargement des paramètres…',de:'Kontoeinstellungen werden geladen…'}
const retryText:Record<Language,string>={en:'Try again',nl:'Opnieuw proberen',fr:'Réessayer',de:'Erneut versuchen'}
const signOutHint:Record<Language,string>={
  en:'If you are still signed in to the deleted account, sign out manually.',
  nl:'Ben je nog aangemeld bij het verwijderde account? Meld je dan handmatig af.',
  fr:'Si vous êtes encore connecté au compte supprimé, déconnectez-vous manuellement.',
  de:'Falls du noch beim gelöschten Konto angemeldet bist, melde dich manuell ab.',
}

export default function SettingsPage({ confirmDeletion = false, accountId = null, onProfileSaved }: { confirmDeletion?: boolean; accountId?: string|null; onProfileSaved?:(id:string,firstName:string,email:string)=>void }) {
  const { language, setLanguage,t } = useI18n()
  const c = copy[language]
  const [firstName,setFirstName] = useState('')
  const [lastName,setLastName] = useState('')
  const [preferredLanguage,setPreferredLanguage]=useState<Language>('en')
  const [savedProfile,setSavedProfile]=useState<ProfileSettings|null>(null)
  const [email,setEmail] = useState('')
  const [busy,setBusy] = useState(false)
  const [message,setMessage] = useState('')
  const [error,setError] = useState('')
  const [signedIn,setSignedIn] = useState(false)
  const [deleted,setDeleted] = useState(false)
  const [profileLoading,setProfileLoading]=useState(Boolean(accountId&&!confirmDeletion))
  const [loadFailed,setLoadFailed]=useState(false)
  const [loadVersion,setLoadVersion]=useState(0)

  const mounted=useRef(false)
  const operation=useRef(false)

  useEffect(()=>{
    mounted.current=true
    return ()=>{mounted.current=false}
  },[])

  useEffect(()=>{
    const client=supabase
    if(!accountId||confirmDeletion)return
    if(!client){setLoadFailed(true);setProfileLoading(false);return}
    let active=true
    setSignedIn(false);setLoadFailed(false);setProfileLoading(true)
    void (async()=>{
      try{
        const token=await verifiedAccountToken(client.auth,accountId,()=>active)
        const scoped=accountDataClient(token)
        const {data:{user},error:authError}=await client.auth.getUser(token)
        if(!active)return
        if(authError||user?.id!==accountId)throw new Error('Account unavailable')
        const {data:profile,error:profileError}=await scoped.from('profiles').select('first_name,last_name,language').eq('id',accountId).maybeSingle()
        if(profileError||!profile)throw new Error('Profile unavailable')
        await verifiedAccountToken(client.auth,accountId,()=>active)
        if(!active)return
        setEmail(user.email??'')
        const saved=profileSettings(profile)
        setSavedProfile(saved);setFirstName(saved.firstName);setLastName(saved.lastName);setPreferredLanguage(saved.preferredLanguage)
        setSignedIn(true)
      }catch{if(active)setLoadFailed(true)}
      finally{if(active)setProfileLoading(false)}
    })()
    return ()=>{active=false}
  },[accountId,confirmDeletion,loadVersion])

  async function save(event:FormEvent){
    event.preventDefault()
    const client=supabase
    if(!client||!accountId||!signedIn||!savedProfile||operation.current)return
    if(!firstName.trim()||!lastName.trim()){setError(t("Please enter both your first name and surname."));setMessage('');return}
    const patch=profilePatch(savedProfile,{firstName,lastName,preferredLanguage})
    if(Object.values(patch).every(value=>value===null)){setError('');setMessage(c.saved);return}
    operation.current=true;setBusy(true);setError('');setMessage('')
    const current=()=>mounted.current
    try{
      const token=await verifiedAccountToken(client.auth,accountId,current)
      const {error:saveError}=await accountDataClient(token).rpc('update_my_profile',patch)
      if(saveError)throw saveError
      const freshToken=await verifiedAccountToken(client.auth,accountId,current)
      const {data:profile,error:profileError}=await accountDataClient(freshToken).from('profiles').select('first_name,last_name,language,email').eq('id',accountId).maybeSingle()
      if(profileError||!profile)throw new Error('Profile unavailable after save')
      if(current()){
        const saved=profileSettings(profile)
        setSavedProfile(saved);setFirstName(saved.firstName);setLastName(saved.lastName);setPreferredLanguage(saved.preferredLanguage)
        onProfileSaved?.(accountId,saved.firstName,typeof profile.email==='string'?profile.email:email)
        if(patch.p_language!==null)setLanguage(saved.preferredLanguage)
        setMessage(copy[patch.p_language!==null?saved.preferredLanguage:language].saved)
      }
    }catch{if(current())setError(c.error)}
    finally{operation.current=false;if(current())setBusy(false)}
  }

  async function requestDeletion(){
    const client=supabase
    if(!client||!accountId||!signedIn||operation.current)return
    operation.current=true;setBusy(true);setError('');setMessage('')
    const current=()=>mounted.current
    try{
      const token=await verifiedAccountToken(client.auth,accountId,current)
      const {data,error:invokeError}=await client.functions.invoke('account-deletion',{
        body:{action:'request',expectedUserId:accountId},headers:{Authorization:'Bearer '+token},
      })
      if(invokeError||data?.success!==true)throw new Error('Request failed')
      await verifiedAccountToken(client.auth,accountId,current)
      if(current())setMessage(c.sent)
    }catch{if(current())setError(c.error)}
    finally{operation.current=false;if(current())setBusy(false)}
  }

  async function confirm(){
    const client=supabase
    if(!client||operation.current||deleted)return
    const token=new URLSearchParams(window.location.search).get('token')
    if(!token){setError(c.error);return}
    operation.current=true;setBusy(true);setError('');setMessage('')
    try{
      // The email token, not the current browser session, authorizes deletion.
      const {data,error:invokeError}=await client.functions.invoke('account-deletion',{body:{action:'confirm',token}})
      if(invokeError||data?.success!==true)throw new Error('Deletion failed')
      const owner=confirmedDeletionOwner(data)
      if(owner){try{await clearScopedWardrobePhotoCache(owner)}catch{/* cloud deletion is already complete */}}
      if(!mounted.current)return
      setDeleted(true);setMessage(c.done+' '+signOutHint[language])
      window.history.replaceState({},'','/account-deletion/confirm')
      // Never sign out the browser automatically: it may be a different
      // account, or may have switched while the deletion was being processed.
    }catch{if(mounted.current)setError(c.error)}
    finally{operation.current=false;if(mounted.current)setBusy(false)}
  }

  return <div className="settings-page page-content">
    <div className="eyebrow">SWATCHWELL</div>
    <h1>{confirmDeletion ? c.confirmTitle : c.title}</h1>
    <p className="settings-intro">{confirmDeletion ? c.confirmText : c.intro}</p>
    {confirmDeletion&&!deleted&&<p className="settings-intro">{billingWarning[language]}</p>}
    {!signedIn&&!confirmDeletion ? profileLoading?<p role="status">{profileLoadingText[language]}</p>:loadFailed?<section className="settings-card"><p role="alert">{c.error}</p><button type="button" className="settings-secondary" onClick={()=>setLoadVersion(value=>value+1)}>{retryText[language]}</button></section>:<p>{c.signIn}</p> : confirmDeletion ? <section className="settings-card settings-danger">{deleted ? <a href="/" className="settings-secondary">Swatchwell</a> : <button className="settings-danger-button" disabled={busy} onClick={confirm}>{busy ? '…' : c.confirmButton}</button>}</section> : <>
      <form className="settings-card" onSubmit={save}>
        <h2>{c.profile}</h2>
        <label>{c.first}<input value={firstName} maxLength={80} required disabled={busy} autoComplete="given-name" onChange={e=>setFirstName(e.target.value)} /></label>
        <label>{c.last}<input value={lastName} maxLength={80} required disabled={busy} autoComplete="family-name" onChange={e=>setLastName(e.target.value)} /></label>
        <label>{c.language}<SwatchSelect value={preferredLanguage} disabled={busy} onValueChange={e=>setPreferredLanguage(e as Language)}><option value="nl">Nederlands</option><option value="en">English</option><option value="fr">Français</option><option value="de">Deutsch</option></SwatchSelect><small className="settings-language-hint">{t("Your preferred language is saved only when you change it here and save. Header and footer language choices affect this device only.")}</small></label>
        <button className="settings-primary" disabled={busy}>{busy ? c.saving : c.save}</button>
      </form>
      {accountId&&<BillingSettings accountId={accountId} />}
      <section className="settings-card settings-danger">
        <h2>{c.deleteTitle}</h2><p>{c.deleteText}</p><p>{billingWarning[language]}</p><p className="settings-email">{email}</p>
        <button type="button" className="settings-danger-button" disabled={busy} onClick={requestDeletion}>{busy ? '…' : c.deleteButton}</button>
      </section>
    </>}
    {message && <p className="settings-success" role="status">{message}</p>}
    {error && <p className="settings-error" role="alert">{error}</p>}
  </div>
}
