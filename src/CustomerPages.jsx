import React,{useEffect,useRef,useState} from "react";
import {login,register,recover,finishAccount,customerOrders,sendCustomerForm} from "./customer.js";
import {brand} from "./brand";
import "./customer.css";
import LogisticsDetails from "./LogisticsDetails.jsx";
const money=m=>m?.currency==="TND"&&Number.isFinite(m.amount)?m.amount.toLocaleString("fr-TN",{minimumFractionDigits:3,maximumFractionDigits:3})+" TND":"Montant indisponible";
const labels={UNCONFIRMED:"En attente de confirmation",UNFULFILLED:"À préparer",PARTIALLY_FULFILLED:"Partiellement expédiée",FULFILLED:"Expédiée",CANCELED:"Annulée",PARTIALLY_RETURNED:"Partiellement retournée",RETURNED:"Retournée",EXPIRED:"Expirée"};
export function AccountPage({session,setSession,go,initialMode="login",link}){
 const [mode,setMode]=useState(initialMode),[email,setEmail]=useState(link?.email||""),[password,setPassword]=useState(""),[message,setMessage]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false),[rows,setRows]=useState([]),[page,setPage]=useState(null),[reload,setReload]=useState(0);
 const lock=useRef(false),controller=useRef(null);
 useEffect(()=>{if(!session)return;const abort=new AbortController();controller.current=abort;setRows([]);setPage(null);setError("");customerOrders(session,null,undefined,abort.signal).then(x=>{if(!abort.signal.aborted){setRows(x.orders);setPage(x.pageInfo);}}).catch(e=>{if(!abort.signal.aborted)setError(e.message);});return()=>abort.abort();},[session,reload]);
 const select=m=>{setMode(m);setPassword("");setMessage("");setError("");};
 async function submit(e){e.preventDefault();if(lock.current)return;lock.current=true;setBusy(true);setMessage("");setError("");
  try{
   if(mode==="login"){setSession(await login(email,password));}
   else if(mode==="register"){const r=await register(email,password,location.origin);setMessage(r.requiresConfirmation?"Si l’adresse est éligible, suivez le lien de confirmation envoyé par email.":"Vous pouvez essayer de vous connecter.");setMode("login");}
   else if(mode==="recover"){await recover(email,location.origin);setMessage("Si un compte correspond, un email de récupération pourra être envoyé.");setMode("login");}
   else{await finishAccount(mode,email,link?.token,password);setMessage(mode==="reset"?"Mot de passe mis à jour. Connectez-vous.":"Compte confirmé. Connectez-vous.");setMode("login");}
  }catch(e){setError(e.message);}finally{setPassword("");lock.current=false;setBusy(false);}
 }
 async function more(){if(lock.current||!page?.hasNextPage||!session)return;lock.current=true;setBusy(true);setError("");const signal=controller.current?.signal;
 try{const next=await customerOrders(session,page.endCursor,undefined,signal);if(!signal?.aborted){setRows(old=>[...new Map([...old,...next.orders].map(o=>[o.id,o])).values()]);setPage(next.pageInfo);}}catch(e){if(!signal?.aborted)setError(e.message);}finally{lock.current=false;setBusy(false);}}
 return <main className="page customer-page"><section className="page-hero"><p className="eyebrow">{brand.name}</p><h1>Mon compte</h1></section>
 {session?<section className="customer-panel"><h2>Bonjour {session.user.firstName||session.user.email}</h2><p>{session.user.email}</p><button className="text-button" onClick={()=>{controller.current?.abort();setSession(null);setRows([]);setPage(null);select("login");}}>Se déconnecter</button><h2>Mes commandes</h2>
 {error?<div role="alert">{error} <button onClick={()=>setReload(x=>x+1)}>Actualiser</button></div>:!page?<p role="status">Chargement…</p>:!rows.length?<p>Aucune commande liée à ce compte.</p>:null}
 {rows.map(o=><article className="customer-order" key={o.id}><h3>Commande #{o.number}</h3><p>{new Date(o.created).toLocaleDateString("fr-TN")} · {labels[o.status]||o.status} · {o.isPaid?"Payée":"Non payée"} · {money(o.total?.gross)}</p><ul>{(o.lines||[]).map((l,i)=><li key={i}>{l.productName} — {l.variantName} × {l.quantity}</li>)}</ul>{(o.fulfillments||[]).filter(x=>x.trackingNumber&&x.status==="FULFILLED").map((x,i)=><p key={i}>Numéro de suivi : {x.trackingNumber}</p>)}<LogisticsDetails session={session} order={o}/></article>)}
 {page?.hasNextPage&&<button disabled={busy} onClick={more}>Afficher plus de commandes</button>}
 <p>Les commandes invitées antérieures ne sont pas automatiquement associées. Pour une question, <button className="text-button" onClick={()=>go("/contact")}>contactez-nous</button>.</p>
 </section>:<section className="customer-panel"><h2>{({login:"Connexion",register:"Créer un compte",recover:"Mot de passe oublié",confirm:"Confirmer mon compte",reset:"Nouveau mot de passe"})[mode]}</h2>
 <form className="customer-form" onSubmit={submit}><label>Email<input type="email" required maxLength="254" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/></label>
 {mode!=="recover"&&<label>{mode==="confirm"?"Mot de passe (si demandé)":"Mot de passe"}<input type="password" required={mode!=="confirm"} minLength={mode==="register"||mode==="reset"?8:undefined} maxLength="128" autoComplete={mode==="register"||mode==="reset"?"new-password":"current-password"} value={password} onChange={e=>setPassword(e.target.value)}/></label>}
 <button className="dark-button" disabled={busy||(["confirm","reset"].includes(mode)&&!link?.token)}>{busy?"Traitement…":({login:"Se connecter",register:"Créer mon compte",recover:"Demander un lien",confirm:"Confirmer",reset:"Modifier le mot de passe"})[mode]}</button></form>
 {error&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
 <div className="customer-actions">{mode!=="login"&&<button disabled={busy} onClick={()=>select("login")}>Connexion</button>}{mode!=="register"&&<button disabled={busy} onClick={()=>select("register")}>Créer un compte</button>}{mode!=="recover"&&<button disabled={busy} onClick={()=>select("recover")}>Mot de passe oublié</button>}</div></section>}
 </main>;
}
export function ContactPage(){const [state,setState]=useState({}),lock=useRef(false);async function submit(e){e.preventDefault();if(lock.current)return;lock.current=true;const form=e.currentTarget;setState({busy:true});
 try{const data=await sendCustomerForm("contact",Object.fromEntries(new FormData(form)));form.reset();setState({message:"Demande enregistrée. Référence : "+data.reference});}catch(e){setState({error:e.message});}finally{lock.current=false;}}
 return <main className="page customer-page"><section className="page-hero"><p className="eyebrow">Nous sommes là</p><h1>Contactez-nous</h1></section><section className="customer-panel"><p>Tunisie {brand.facebook&&<> · <a href={brand.facebook}>Facebook</a></>}{brand.instagram&&<> · <a href={brand.instagram}>Instagram</a></>}{brand.tiktok&&<> · <a href={brand.tiktok}>TikTok</a></>}</p><form className="customer-form" onSubmit={submit}><label>Nom<input name="name" required maxLength="120" autoComplete="name"/></label><label>Email<input name="email" type="email" required maxLength="254" autoComplete="email"/></label><label>Message<textarea name="message" required minLength="5" maxLength="3000" rows="6"/></label><small>Vos coordonnées sont utilisées pour traiter cette demande.</small><button className="dark-button" disabled={state.busy}>Envoyer le message</button></form>{state.message&&<p role="status">{state.message}</p>}{state.error&&<p role="alert">{state.error}</p>}</section></main>;
}
export function NewsletterForm(){const [state,setState]=useState({}),lock=useRef(false);async function submit(e){e.preventDefault();if(lock.current)return;lock.current=true;const form=e.currentTarget;setState({busy:true});try{await sendCustomerForm("newsletter",{email:form.elements.email.value,consent:form.elements.consent.checked});form.reset();setState({message:"Si une confirmation est nécessaire, consultez votre boîte email."});}catch(e){setState({error:e.message});}finally{lock.current=false;}}
 return <section className="newsletter"><div><p className="eyebrow">La newsletter Zain</p><h2>Recevez nos nouveautés et conseils beauté</h2></div><div><form className="customer-newsletter" onSubmit={submit}><label>Email newsletter<input name="email" type="email" required maxLength="254" autoComplete="email"/></label><label className="newsletter-consent"><input name="consent" type="checkbox" required/> Je souhaite recevoir les nouveautés par email. Désinscription possible à tout moment.</label><button disabled={state.busy}>S’inscrire →</button></form>{state.message&&<p role="status">{state.message}</p>}{state.error&&<p role="alert">{state.error}</p>}</div></section>;
}
