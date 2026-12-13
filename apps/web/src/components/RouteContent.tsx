import { Component, Suspense, type ReactNode } from "react";
import type { Language } from "../lib/i18n";

const copy: Record<Language, readonly [string,string,string]> = {
  en: ["Loading this page…","This page could not be loaded. Refresh to try again.","Refresh page"],
  nl: ["Deze pagina wordt geladen…","Deze pagina kon niet worden geladen. Vernieuw om opnieuw te proberen.","Pagina vernieuwen"],
  fr: ["Chargement de cette page…","Cette page n’a pas pu être chargée. Actualisez pour réessayer.","Actualiser la page"],
  de: ["Diese Seite wird geladen…","Diese Seite konnte nicht geladen werden. Aktualisiere die Seite und versuche es erneut.","Seite aktualisieren"],
};

class PageLoadBoundary extends Component<{language:Language;children:ReactNode},{failed:boolean}> {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  render(){
    if(!this.state.failed)return this.props.children;
    const [,message,retry]=copy[this.props.language];
    return <div className="page-content route-content-status">
      <p role="alert">{message}</p>
      <button type="button" className="primary-button" onClick={()=>window.location.reload()}>{retry}</button>
    </div>;
  }
}

/** Keep the navigation visible during route loading. The parent keys the
 * boundary by route/account generation, and a failed chunk never triggers an
 * automatic reload or a retry of a write. Users can choose to refresh. */
export function RouteContent({children,language}:{children:ReactNode;language:Language}){
  return <PageLoadBoundary language={language}>
    <Suspense fallback={<div className="page-content route-content-status" role="status">{copy[language][0]}</div>}>
      {children}
    </Suspense>
  </PageLoadBoundary>;
}
