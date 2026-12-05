import { useEffect, useRef, useState } from 'react'
import { hostedBillingUrl, type BillingDestination } from '@swatchwell/shared'
import { supabase } from '../../lib/supabase'
import { useI18n } from '../../lib/i18n'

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

export default function BillingSettings() {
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
  const mounted = useRef(false)
  const accountId = useRef<string | null>(null)
  const refreshVersion = useRef(0)
  const actionBusy = useRef(false)

  async function refresh() {
    if (!mounted.current) return
    const version = ++refreshVersion.current
    const current = () => mounted.current && version === refreshVersion.current
    if (!supabase) { setLoading(false); return }
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser()
      if (!current()) return
      if (authError || !user?.email_confirmed_at) {
        accountId.current = null; setSignedIn(false); setUsers([]); setSubscriptions({}); setSubscription(null); setRole('user'); setPremium(false)
        return
      }
      const { data: profile, error: profileError } = await supabase.from('profiles').select('role,is_premium').eq('id', user.id).maybeSingle()
      const { data: sub, error: subscriptionError } = await supabase.from('billing_subscriptions').select('status,current_period_end,cancel_at_period_end').eq('user_id', user.id).maybeSingle()
      if (!current()) return
      if (profileError || subscriptionError || !profile) throw new Error('Billing details unavailable')
      let adminUsers: AdminUser[] = []
      let adminSubscriptions: Record<string, AdminSubscription> = {}
      if (profile.role === 'admin') {
        const { data: rows, error: rowsError } = await supabase.from('profiles').select('id,email,role,is_premium,premium_source').order('created_at', { ascending: false })
        const { data: subscriptionRows, error: subscriptionsError } = await supabase.from('billing_subscriptions').select('user_id,stripe_subscription_id,status,cancel_at_period_end')
        if (rowsError || subscriptionsError) throw new Error('Admin billing details unavailable')
        adminUsers = (rows ?? []) as AdminUser[]
        adminSubscriptions = Object.fromEntries((subscriptionRows ?? []).map(row => [row.user_id, { stripe_subscription_id: row.stripe_subscription_id, status: row.status, cancel_at_period_end: row.cancel_at_period_end }]))
      }
      const { data: latest } = await supabase.auth.getSession()
      if (!current() || latest.session?.user.id !== user.id) return
      accountId.current = user.id
      setSignedIn(true); setRole(profile.role); setPremium(Boolean(profile.is_premium)); setSubscription(sub)
      setUsers(adminUsers); setSubscriptions(adminSubscriptions)
    } catch {
      if (!current()) return
      accountId.current = null; setSignedIn(false); setUsers([]); setSubscriptions({}); setSubscription(null); setRole('user'); setPremium(false); setError(c.error)
    } finally { if (current()) setLoading(false) }
  }

  useEffect(() => {
    mounted.current = true
    void refresh()
    return () => { mounted.current = false; accountId.current = null; refreshVersion.current++ }
  }, [])

  async function verifiedBillingSession() {
    const expected = accountId.current
    if (!supabase || !mounted.current || !expected) throw new Error('Account changed')
    const { data: { session }, error: sessionError } = await supabase.auth.getSession()
    if (sessionError || !session || session.user.id !== expected) throw new Error('Account changed')
    const { data: { user }, error: authError } = await supabase.auth.getUser(session.access_token)
    if (authError || user?.id !== expected || !user.email_confirmed_at || !mounted.current || accountId.current !== expected) throw new Error('Account changed')
    return session
  }

  async function openBilling(destination: BillingDestination) {
    if (!supabase || actionBusy.current) return
    actionBusy.current = true; setBusy(true); setError('')
    try {
      const session = await verifiedBillingSession()
      const functionName = destination === 'portal' ? 'create-billing-portal' : 'create-checkout-session'
      const { data, error: invokeError } = await supabase.functions.invoke(functionName, { body: {}, headers: { Authorization: 'Bearer ' + session.access_token } })
      const url = hostedBillingUrl(data?.url, destination)
      if (invokeError || !url) throw new Error('Billing could not be opened')
      const latest = await verifiedBillingSession()
      if (latest.user.id !== session.user.id || !mounted.current) return
      window.location.assign(url)
    } catch { if (mounted.current) setError(c.error) }
    finally { actionBusy.current = false; if (mounted.current) setBusy(false) }
  }

  function openCheckout() { return openBilling('checkout') }
  function openPortal() { return openBilling('portal') }

  async function setUserPremium(userId: string, enabled: boolean) {
    if (!supabase || actionBusy.current || role !== 'admin') return
    actionBusy.current = true; setBusy(true); setError(''); setNotice('')
    try { await verifiedBillingSession() } catch { actionBusy.current = false; if (mounted.current) { setError(c.error); setBusy(false) }; return }
    const { error: rpcError } = await supabase.rpc('admin_set_premium', { p_user_id: userId, p_enabled: enabled })
    if (!mounted.current) { actionBusy.current = false; return }
    if (rpcError) {
      const missingFunction = rpcError.code === 'PGRST202' || rpcError.message.toLowerCase().includes('admin_set_premium')
      setError(missingFunction ? c.migrationMissing : c.grantFailure + rpcError.message)
    } else {
      setNotice(c.grantSuccess)
    }
    await refresh()
    actionBusy.current = false; if (mounted.current) setBusy(false)
  }

  async function updateSubscription(userId: string, action: 'cancel_now' | 'cancel_at_period_end' | 'resume') {
    if (!supabase || actionBusy.current || role !== 'admin' || !subscriptions[userId]?.stripe_subscription_id) return
    const expectedSubscriptionId = subscriptions[userId].stripe_subscription_id
    if (action === 'cancel_now' && !window.confirm('Cancel this Stripe subscription immediately?')) return
    actionBusy.current = true; setBusy(true); setError(''); setNotice('')
    try {
      const session = await verifiedBillingSession()
      const { error: invokeError } = await supabase.functions.invoke('admin-update-subscription', { body: { userId, action, expectedSubscriptionId, expectedActorId: session.user.id }, headers: { Authorization: 'Bearer ' + session.access_token } })
      if (invokeError) throw invokeError
    } catch { if (mounted.current) setError(c.error) }
    finally { await refresh(); actionBusy.current = false; if (mounted.current) setBusy(false) }
  }

  if (loading) return <section className="settings-card"><p>{c.loading}</p></section>
  if (!signedIn) return <section className="settings-card"><h2>{c.title}</h2><p>{error || c.signIn}</p></section>

  return <section className="settings-card billing-settings">
    <h2>{c.title}</h2>
    <p>{c.intro}</p>
    <div className="billing-plan">
      <div><strong>{role === 'admin' || premium ? c.premium : c.free}</strong><p>{role === 'admin' ? c.admin : c.price}</p></div>
      {role !== 'admin' && !premium && <button type="button" className="settings-primary" disabled={busy} onClick={() => void openCheckout()}>{c.subscribe}</button>}
      {role !== 'admin' && premium && <button type="button" className="settings-primary" disabled={busy} onClick={() => void openPortal()}>{c.manage}</button>}
    </div>
    {subscription && <div className="billing-status">
      <p>{subscription.status === 'active' ? c.active : subscription.status === 'past_due' ? c.pastDue : subscription.status === 'canceled' ? c.cancelled : subscription.status}</p>
      {subscription.cancel_at_period_end && subscription.current_period_end && <p>{c.cancelAt} {new Date(subscription.current_period_end).toLocaleDateString(language)}</p>}
      {role !== 'admin' && <button type="button" className="settings-secondary" disabled={busy} onClick={() => void openPortal()}>{c.manage}</button>}
    </div>}
    {error && <p className="settings-error" role="alert">{error}</p>}
    {notice && <p className="settings-success" role="status">{notice}</p>}
    {role === 'admin' && <div className="billing-admin">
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
