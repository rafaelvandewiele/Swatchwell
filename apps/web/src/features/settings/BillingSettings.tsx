import { useEffect, useRef, useState } from 'react'
import { verifiedAccountToken, hostedBillingUrl, hasNonterminalSubscription, type BillingDestination } from '@swatchwell/shared'
import { supabase, accountDataClient } from '../../lib/supabase'
import { useI18n } from '../../lib/i18n'
import WithdrawalReviewPanel,{withdrawalReviewEnabled} from './WithdrawalReviewPanel'
import ContractReviewPanel,{contractReviewEnabled} from './ContractReviewPanel'
import ContractRecoveryPanel,{contractRecoveryEnabled} from './ContractRecoveryPanel'
import {WithdrawalLink} from '../legal/WithdrawalPage'

type Subscription = {
  status: string
  current_period_end: string | null
  cancel_at_period_end: boolean
}

type AdminUser = {
  id: string
  email: string
  role: string
  is_premium: boolean
  premium_source: string
}
type AdminSubscription = { stripe_subscription_id: string; status: string; cancel_at_period_end: boolean }

const copy = {
  en: { title:'Swatchwell Premium', intro:'Unlock guided colour combinations and upcoming premium features.', free:'Free plan', premium:'Premium', price:'€2.99 / month', subscribe:'Subscribe', manage:'Manage subscription and invoices', admin:'Administrator access is always Premium.', cancelAt:'Renews are cancelled. Access remains available until', loading:'Loading billing details…', signIn:'Sign in to manage your subscription.', error:'Billing could not be completed. Please try again.', grantSuccess:'Premium access updated successfully.', grantFailure:'Premium access could not be updated: ', migrationMissing:'The Premium admin database function is not installed. Apply the Stripe subscriptions migration in Supabase, then try again.', users:'User access management', grant:'Grant Premium', revoke:'Revoke Premium', source:'Access source', active:'Active', pastDue:'Payment overdue', cancelled:'Cancelled', noSubscription:'No active subscription.', cancelNow:'Cancel immediately', cancelEnd:'Cancel at period end', resume:'Resume renewal' },
  nl: { title:'Swatchwell Premium', intro:'Ontgrendel begeleide kleurencombinaties en toekomstige premiumfuncties.', free:'Gratis abonnement', premium:'Premium', price:'€2,99 / maand', subscribe:'Abonneren', manage:'Abonnement en facturen beheren', admin:'Administrator-toegang heeft altijd Premium.', cancelAt:'De verlenging is stopgezet. Je behoudt toegang tot', loading:'Betalingsgegevens laden…', signIn:'Meld je aan om je abonnement te beheren.', error:'De betaling kon niet worden gestart. Probeer opnieuw.', grantSuccess:'Premium-toegang is bijgewerkt.', grantFailure:'Premium-toegang kon niet worden bijgewerkt: ', migrationMissing:'De databasefunctie voor Premium-beheer is niet geïnstalleerd. Voer de Stripe-subscriptions-migratie uit in Supabase en probeer opnieuw.', users:'Gebruikerstoegang beheren', grant:'Premium toekennen', revoke:'Premium intrekken', source:'Toegangsbron', active:'Actief', pastDue:'Betaling achterstallig', cancelled:'Stopgezet', noSubscription:'Geen actief abonnement.', cancelNow:'Onmiddellijk stopzetten', cancelEnd:'Stopzetten op einddatum', resume:'Verlenging hervatten' },
  fr: { title:'Swatchwell Premium', intro:'Débloquez les combinaisons de couleurs guidées et les prochaines fonctionnalités Premium.', free:'Offre gratuite', premium:'Premium', price:'2,99 € / mois', subscribe:'S’abonner', manage:'Gérer l’abonnement et les factures', admin:'L’accès administrateur inclut toujours Premium.', cancelAt:'Le renouvellement est désactivé. Votre accès reste actif jusqu’au', loading:'Chargement des informations de facturation…', signIn:'Connectez-vous pour gérer votre abonnement.', error:'Le paiement n’a pas pu démarrer. Veuillez réessayer.', grantSuccess:'L’accès Premium a été mis à jour.', grantFailure:'Impossible de mettre à jour l’accès Premium : ', migrationMissing:'La fonction de gestion Premium n’est pas installée dans la base de données. Appliquez la migration Stripe dans Supabase, puis réessayez.', users:'Gérer les accès utilisateurs', grant:'Accorder Premium', revoke:'Retirer Premium', source:'Source d’accès', active:'Actif', pastDue:'Paiement en retard', cancelled:'Résilié', noSubscription:'Aucun abonnement actif.', cancelNow:'Résilier immédiatement', cancelEnd:'Résilier à la fin de la période', resume:'Reprendre le renouvellement' },
  de: { title:'Swatchwell Premium', intro:'Schalte geführte Farbkombinationen und kommende Premium-Funktionen frei.', free:'Kostenloser Tarif', premium:'Premium', price:'2,99 € / Monat', subscribe:'Abonnieren', manage:'Abonnement und Rechnungen verwalten', admin:'Administratorzugriff beinhaltet immer Premium.', cancelAt:'Die Verlängerung wurde deaktiviert. Dein Zugang bleibt bis zum', loading:'Abrechnungsdaten werden geladen…', signIn:'Melde dich an, um dein Abonnement zu verwalten.', error:'Die Zahlung konnte nicht gestartet werden. Bitte versuche es erneut.', grantSuccess:'Der Premium-Zugang wurde aktualisiert.', grantFailure:'Der Premium-Zugang konnte nicht aktualisiert werden: ', migrationMissing:'Die Premium-Admin-Datenbankfunktion ist nicht installiert. Wende die Stripe-Migration in Supabase an und versuche es erneut.', users:'Benutzerzugriff verwalten', grant:'Premium gewähren', revoke:'Premium entziehen', source:'Zugriffsquelle', active:'Aktiv', pastDue:'Zahlung überfällig', cancelled:'Gekündigt', noSubscription:'Kein aktives Abonnement.', cancelNow:'Sofort kündigen', cancelEnd:'Zum Periodenende kündigen', resume:'Verlängerung fortsetzen' },
} as const
const retryText={en:'Try again',nl:'Opnieuw proberen',fr:'Réessayer',de:'Erneut versuchen'} as const
const contractCopy={
  en:{pending:"Check your email for the contract information. Once it has been delivered, select Subscribe again. No payment has been made.",failed:"The contract information could not be delivered. Contact support before subscribing.",recovery:"Contact support to review your previous contract information before trying to subscribe again."},
  nl:{pending:"Controleer je e-mail voor de contractinformatie. Klik opnieuw op Abonneren zodra die is bezorgd. Er is nog geen betaling uitgevoerd.",failed:"De contractinformatie kon niet worden bezorgd. Contacteer support voordat je abonneert.",recovery:"Contacteer support om je eerdere contractinformatie te controleren voordat je opnieuw probeert te abonneren."},
  fr:{pending:"Consultez votre e-mail pour les informations contractuelles. Après leur livraison, cliquez à nouveau sur S’abonner. Aucun paiement n’a été effectué.",failed:"Les informations contractuelles n’ont pas pu être livrées. Contactez l’assistance avant de vous abonner.",recovery:"Contactez l’assistance pour vérifier vos informations contractuelles précédentes avant de réessayer."},
  de:{pending:"Prüfe deine E-Mails auf die Vertragsinformationen. Wähle nach der Zustellung erneut Abonnieren. Es wurde noch keine Zahlung ausgeführt.",failed:"Die Vertragsinformationen konnten nicht zugestellt werden. Kontaktiere vor dem Abonnieren den Support.",recovery:"Kontaktiere den Support, um die bisherigen Vertragsinformationen vor einem erneuten Abonnementversuch zu prüfen."}
} as const

export default function BillingSettings({accountId}:{accountId:string}) {
  const { language } = useI18n()
  const c = copy[language]
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [signedIn, setSignedIn] = useState(false)
  const [role, setRole] = useState('user')
  const [premium, setPremium] = useState(false)
  const [subscription, setSubscription] = useState<Subscription | null>(null)
  const [users, setUsers] = useState<AdminUser[]>([])
  const [subscriptions, setSubscriptions] = useState<Record<string, AdminSubscription>>({})
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const mounted=useRef(false)
  const refreshVersion=useRef(0)
  const operation=useRef(false)
  const current=()=>mounted.current

  async function refresh(){
    if(!mounted.current)return
    const version=++refreshVersion.current
    const valid=()=>mounted.current&&version===refreshVersion.current
    try{
      if(!supabase)throw new Error('Account unavailable')
      const token=await verifiedAccountToken(supabase.auth,accountId,valid)
      const scoped=accountDataClient(token)
      const [{data:profile,error:profileError},{data:sub,error:subscriptionError}]=await Promise.all([
        scoped.from('profiles').select('role,is_premium').eq('id',accountId).maybeSingle(),
        scoped.from('billing_subscriptions').select('status,current_period_end,cancel_at_period_end').eq('user_id',accountId).maybeSingle(),
      ])
      if(profileError||subscriptionError||!profile)throw new Error('Billing unavailable')
      let adminUsers:AdminUser[]=[]
      let adminSubscriptions:Record<string,AdminSubscription>={}
      if(profile.role==='admin'){
        const [{data:rows,error:rowsError},{data:subs,error:subsError}]=await Promise.all([
          scoped.from('profiles').select('id,email,role,is_premium,premium_source').order('created_at',{ascending:false}),
          scoped.from('billing_subscriptions').select('user_id,stripe_subscription_id,status,cancel_at_period_end'),
        ])
        if(rowsError||subsError)throw new Error('Admin billing unavailable')
        adminUsers=(rows??[]) as AdminUser[]
        adminSubscriptions=Object.fromEntries((subs??[]).map(row=>[row.user_id,{stripe_subscription_id:row.stripe_subscription_id,status:row.status,cancel_at_period_end:row.cancel_at_period_end}]))
      }
      await verifiedAccountToken(supabase.auth,accountId,valid)
      if(!valid())return
      setSignedIn(true);setRole(profile.role);setPremium(Boolean(profile.is_premium));setSubscription(sub)
      setUsers(adminUsers);setSubscriptions(adminSubscriptions)
    }catch{
      if(!valid())return
      setSignedIn(false);setRole('user');setPremium(false);setSubscription(null);setUsers([]);setSubscriptions({});setError(c.error)
    }finally{if(valid())setLoading(false)}
  }

  useEffect(()=>{
    mounted.current=true
    void refresh()
    return ()=>{mounted.current=false;refreshVersion.current++}
  },[accountId])

  async function openBilling(destination:BillingDestination){
    const client=supabase
    if(!client||operation.current||!signedIn||role==='admin')return
    operation.current=true;setBusy(true);setError('');setNotice('')
    try{
      const token=await verifiedAccountToken(client.auth,accountId,current)
      const scoped=accountDataClient(token)
      const [{data:profile,error:profileError},{data:sub,error:subError}]=await Promise.all([
        scoped.from('profiles').select('role,is_premium').eq('id',accountId).maybeSingle(),
        scoped.from('billing_subscriptions').select('status').eq('user_id',accountId).maybeSingle(),
      ])
      if(profileError||subError||!profile||profile.role==='admin'||!current())throw new Error('Billing unavailable')
      if(destination==='checkout'&&(profile.is_premium||(sub&&hasNonterminalSubscription(sub.status))))throw new Error('Existing subscription')
      const actionToken=await verifiedAccountToken(client.auth,accountId,current)
      const name=destination==='checkout'?'create-checkout-session':'create-billing-portal'
      const {data,error:invokeError}=await client.functions.invoke(name,{body:{expectedUserId:accountId},headers:{Authorization:'Bearer '+actionToken}})
      if(!invokeError&&destination==='checkout'&&(data?.status==='awaiting_contract_delivery'||data?.status==='contract_delivery_failed'||data?.status==='contract_recovery_required')){
        await verifiedAccountToken(client.auth,accountId,current)
        if(current()){
          if(data.status==='awaiting_contract_delivery')setNotice(contractCopy[language].pending)
          else setError(data.status==='contract_recovery_required'?contractCopy[language].recovery:contractCopy[language].failed)
        }
        return
      }
      const url=hostedBillingUrl(data?.url,destination)
      if(invokeError||!url)throw new Error('Billing unavailable')
      await verifiedAccountToken(client.auth,accountId,current)
      if(current())window.location.assign(url)
    }catch{if(current())setError(c.error)}
    finally{operation.current=false;if(current())setBusy(false)}
  }
  function openCheckout(){return openBilling('checkout')}
  function openPortal(){return openBilling('portal')}

  async function setUserPremium(userId:string,enabled:boolean){
    const client=supabase
    if(!client||operation.current||role!=='admin')return
    operation.current=true;setBusy(true);setError('');setNotice('')
    try{
      const token=await verifiedAccountToken(client.auth,accountId,current)
      const {error:rpcError}=await accountDataClient(token).rpc('admin_set_premium',{p_user_id:userId,p_enabled:enabled})
      if(rpcError)throw rpcError
      await verifiedAccountToken(client.auth,accountId,current)
      if(current())setNotice(c.grantSuccess)
    }catch{if(current())setError(c.error)}
    finally{if(current())await refresh();operation.current=false;if(current())setBusy(false)}
  }

  async function updateSubscription(userId:string,action:'cancel_now'|'cancel_at_period_end'|'resume'){
    const client=supabase
    const expected= subscriptions[userId]?.stripe_subscription_id
    if(!client||operation.current||role!=='admin'||!expected)return
    if(action==='cancel_now'&&!window.confirm('Cancel this Stripe subscription immediately?'))return
    operation.current=true;setBusy(true);setError('');setNotice('')
    try{
      const token=await verifiedAccountToken(client.auth,accountId,current)
      const {data:sub,error:subError}=await accountDataClient(token).from('billing_subscriptions').select('stripe_subscription_id').eq('user_id',userId).maybeSingle()
      if(subError||sub?.stripe_subscription_id!==expected)throw new Error('Subscription changed')
      const actionToken=await verifiedAccountToken(client.auth,accountId,current)
      const {data,error:invokeError}=await client.functions.invoke('admin-update-subscription',{
        body:{userId,action,expectedActorId:accountId,expectedSubscriptionId:expected},
        headers:{Authorization:'Bearer '+actionToken},
      })
      if(invokeError||data?.success!==true)throw new Error('Billing unavailable')
      await verifiedAccountToken(client.auth,accountId,current)
    }catch{if(current())setError(c.error)}
    finally{if(current())await refresh();operation.current=false;if(current())setBusy(false)}
  }

  const manageExisting=Boolean(subscription&&hasNonterminalSubscription(subscription.status))
  const paymentPending={en:'Initial payment pending',nl:'Eerste betaling in behandeling',fr:'Premier paiement en attente',de:'Erste Zahlung ausstehend'}[language]

  if (loading) return <section className="settings-card"><p>{c.loading}</p></section>
  if (!signedIn) return <section className="settings-card"><h2>{c.title}</h2><p role="alert">{error||c.signIn}</p><button type="button" className="settings-secondary" disabled={busy} onClick={()=>{setError('');setLoading(true);void refresh()}}>{retryText[language]}</button></section>

  return <section className="settings-card billing-settings">
    <h2>{c.title}</h2>
    <p>{c.intro}</p>
    <div className="billing-plan">
      <div><strong>{role === 'admin' || premium ? c.premium : c.free}</strong><p>{role === 'admin' ? c.admin : c.price}</p></div>
      {role !== 'admin' && !premium && !manageExisting && <button type="button" className="settings-primary" disabled={busy} onClick={() => void openCheckout()}>{c.subscribe}</button>}
      {role !== 'admin' && (premium||manageExisting) && <button type="button" className="settings-primary" disabled={busy} onClick={() => void openPortal()}>{c.manage}</button>}
    </div>
    {subscription && <div className="billing-status">
      <p>{subscription.status === 'active' ? c.active : subscription.status === 'past_due' ? c.pastDue : subscription.status === 'canceled' ? c.cancelled : subscription.status === 'incomplete' ? paymentPending : subscription.status}</p>
      {subscription.cancel_at_period_end && subscription.current_period_end && <p>{c.cancelAt} {new Date(subscription.current_period_end).toLocaleDateString(language)}</p>}
      {role !== 'admin' && <button type="button" className="settings-secondary" disabled={busy} onClick={() => void openPortal()}>{c.manage}</button>}
    </div>}
    {error && <p className="settings-error" role="alert">{error}</p>}
    {notice && <p className="settings-success" role="status">{notice}</p>}
    {role !== 'admin' && <WithdrawalLink className="settings-secondary"/>}
    {role === 'admin' && <div className="billing-admin">
      {withdrawalReviewEnabled&&<WithdrawalReviewPanel key={accountId} accountId={accountId}/>}
      {contractReviewEnabled&&<ContractReviewPanel key={"contract-"+accountId} accountId={accountId}/>}
      {contractRecoveryEnabled&&<ContractRecoveryPanel key={"contract-recovery-"+accountId} accountId={accountId}/>}
      <h3>{c.users}</h3>
      {users.filter(user => user.role !== 'admin').map(user => <div className="billing-user" key={user.id}>
        <div><strong>{user.email}</strong><small>{c.source}: {user.premium_source}</small></div>
        <div className="billing-user-actions">
          <button type="button" className="settings-secondary" disabled={busy} onClick={() => void setUserPremium(user.id, user.premium_source !== 'admin')}>{user.premium_source === 'admin' ? c.revoke : c.grant}</button>
          {subscriptions[user.id] && subscriptions[user.id].status !== 'canceled' && <>
            {subscriptions[user.id].cancel_at_period_end
              ? <button type="button" className="settings-secondary" disabled={busy} onClick={() => void updateSubscription(user.id, 'resume')}>{c.resume}</button>
              : <button type="button" className="settings-secondary" disabled={busy} onClick={() => void updateSubscription(user.id, 'cancel_at_period_end')}>{c.cancelEnd}</button>}
            <button type="button" className="settings-danger-button" disabled={busy} onClick={() => void updateSubscription(user.id, 'cancel_now')}>{c.cancelNow}</button>
          </>}
        </div>
      </div>)}
    </div>}
  </section>
}
