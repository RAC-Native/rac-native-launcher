import {useEffect, useState} from 'react'
import {createRoot} from 'react-dom/client'
import '@fontsource/inter/latin-500.css'
import '@fontsource/space-grotesk/latin-600.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import {Planet} from '../../src/renderer/src/components/Planet'
import {Stars} from '../../src/renderer/src/components/Stars'
import {applySound,gameRunning,sfx} from '../../src/renderer/src/sound'
import {settingIndex} from '../../src/shared/settings'
import {gameOptions} from './gameOptions'
import './library.css'

const catalog = Object.values(import.meta.glob('../../games/*.json', {eager:true,import:'default'}))
  .sort((a,b)=>a.order-b.order)
const duration = seconds => [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(n=>String(n).padStart(2,'0')).join(':')
function GameOptions({game,chapter,gt,t,home,override}) {
  const defs=gameOptions(game)
  const pages=Array.from(new Set(defs.map(d=>d.page)))
  const [tab,setTab]=useState(pages[0])
  const [values,setValues]=useState(undefined)
  const [hint,explain]=useState('')
  useEffect(()=>{
    window.renderOptions=(id,result)=>{if(id===chapter)setValues(result)}
    Android.gameOptions(chapter,'',0)
    return ()=>{delete window.renderOptions}
  },[chapter])
  return <>
    <small>{game.title}</small>
    <h1>{t('Opzioni di gioco','Game options')}</h1>
    <div className="actions tabs">{pages.map(p=>
      <button key={p} aria-current={tab===p} onClick={()=>{setTab(p);explain('')}}>{gt(p)}</button>)}</div>
    {values===undefined?<p>…</p>:values===null?<p className="warning">{t('Impossibile leggere o salvare le opzioni.','Could not read or save options.')}</p>:<>
      <p>{hint || t('Le modifiche si applicano dal prossimo avvio.','Changes take effect on next launch.')}</p>
      <div className="settings game-settings">{defs.filter(d=>d.page===tab).map(d=>{
        const forced=chapter===1 && d.key==='render_scale' && override
        const index=settingIndex(d,forced?(override===1?'75':'50'):values[d.key])
        const adjust=step=>{
          const next=(index+step+d.values.length)%d.values.length
          explain(gt(d.help))
          setValues(prev=>({...prev,[d.key]:d.stored[next]}))
          Android.gameOptions(chapter,d.key,next)
        }
        return <button key={d.key} onFocus={()=>explain(gt(d.help))} onClick={()=>adjust(1)}
          onKeyDown={e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight')adjust(e.key==='ArrowLeft'?-1:1)}}>
          {gt(d.label)}<b>‹ {gt(d.values[index])} ›</b>
        </button>
      })}</div>
    </>}
    <div className="actions">{home}</div>
  </>
}

function Library() {
  const [page,show]=useState('game')
  const [elapsed,tick]=useState(0)
  const open = name => {
    show(name)
    document.querySelector('article')?.scrollTo(0,0)
    requestAnimationFrame(()=>document.querySelector('.details button:enabled')?.focus())
  }
  const select = i => Android.choose(i+1)
  const [info, setInfo] = useState({chapter:1, packaged:false, busy:false, ready:false, status:'', progress:0})
  const o=info.options??{it:navigator.language.startsWith('it'),scale:100}
  const t=(a,b)=>o.it?a:b
  const modes=[t('Manuale','Manual'),t('Verifica ogni giorno','Daily check'),t('Scarica su rete non a consumo','Download on unmetered networks')]
  const option=(key,name,value)=><button onClick={()=>Android.preference(key)}>{name}<b>{value}</b></button>
  useEffect(()=>{
    applySound({sounds:!!(o.sfx||o.ambience),sfxVolume:o.sfx,ambienceVolume:o.ambience})
    document.documentElement.lang=o.it?'it':'en'
  },[o.it,o.sfx,o.ambience])
  useEffect(()=>{ gameRunning(info.busy) },[info.busy])
  const [touch, toggle] = useState(true)
  const [dimmed, setDimmed] = useState(false)
  const [wakeCount, wake] = useState(0)
  const showProgress = () => { setDimmed(false); wake(n=>n+1) }
  useEffect(()=>{
    if (!info.busy) { setDimmed(false); return }
    const timer=setTimeout(()=>setDimmed(true),60000)
    return ()=>clearTimeout(timer)
  },[info.busy,wakeCount])
  useEffect(()=>{ Android.dim(dimmed && info.busy) },[dimmed,info.busy])
  useEffect(()=>{
    tick(info.elapsed??0)
    if (!info.busy) return
    const clock=setInterval(()=>tick(x=>x+1),1000)
    return ()=>clearInterval(clock)
  },[info.busy,info.elapsed])
  const games=info.playStore||info.games?.[3]==='missing'?catalog.slice(0,3):catalog
  const index = Math.min(info.chapter-1,games.length-1)
  const disc = ['PAL / NTSC-U','NTSC-U 1.01','NTSC-U','NTSC-U'][index]
  const game = games[index]
  const gt=text=>(o.it?game.l10n?.it?.[text]:null)??text
  const p=info.ready?info.lastGame:null
  const [preview,previewPlanet]=useState(null)
  const visited=game.planets.filter(pl=>pl.id===p?.planet || p?.visited?.includes(pl.id))
  const current=game.planets.find(pl=>pl.id===p?.planet)??game.planets.find(pl=>pl.id===game.coverPlanet)??game.planets[0]
  const planet=visited.find(pl=>pl.id===preview)??current
  useEffect(()=>previewPlanet(null),[index,page])
  useEffect(()=>{
    window.renderState = state => {
      setInfo(state)
      toggle(state.touch)
      if(state.busy) show(state.cardBusy?'cards':'game')
    }
    Android.refresh()
  },[])
  useEffect(()=>{
    window.pad = key => {
      if (info.busy) { showProgress(); return }
      const row = Array.from(document.querySelectorAll('button:enabled'))
      const active = document.activeElement
      const current = row.includes(active)?active:row[index]
      if (!current) return
      if(key==='next'||key==='prev') {
        const n=(index+(key==='next'?1:-1)+games.length)%games.length
        row[n].click(); row[n].focus(); return
      }
      if(key==='options'||key==='setup') {
        if (info.packaged && info.supported) open(key==='options' && index<3 && info.ready?'options':'setup')
        return
      }
      if(current.closest('.game-settings') && (key==='left'||key==='right')) {
        current.dispatchEvent(new KeyboardEvent('keydown',{key:key==='left'?'ArrowLeft':'ArrowRight',bubbles:true}))
        return
      }
      if (key==='ok') { current.click(); return }
      if (key==='back') {
        if(page!=='game') open('game')
        else if (!current.closest('nav')) row[index]?.focus()
        else Android.back()
        return
      }
      if (current.closest('nav') && (key==='left'||key==='right')) {
        const n=(row.indexOf(current)+(key==='left'?-1:1)+games.length)%games.length
        row[n].click(); row[n].focus(); return
      }
      if (current.closest('nav') && key==='down') {
        document.querySelector('.details button:enabled')?.focus(); return
      }
      const horizontal=key==='left'||key==='right'
      const point = b => {const r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}
      const [x,y]=point(current)
      const score = b => {
        const [u,v]=point(b)
        const along=horizontal?u-x:v-y, across=horizontal?v-y:u-x
        return along*(key==='left'||key==='up'?-1:1)>5 ? Math.abs(along)+2*Math.abs(across) : Infinity
      }
      row.filter(b=>Number.isFinite(score(b))).sort((a,b)=>score(a)-score(b))[0]?.focus()
    }
  },[index,info.busy,info.ready,info.packaged,info.supported,page,games.length])
  const required=info.minimum+5
  const canImport=info.space>=required
  const canBuild=info.space>=info.minimum
  const home=<button disabled={info.busy} onClick={()=>open('game')}>← {t('Libreria','Library')}</button>
  return <section style={{'--accent':game.accent,'--scale':o.scale/100}}
    onClickCapture={e=>{if(e.target.closest('button:enabled')) sfx('select')}}
    onFocus={e=>{if(e.target.matches('button:focus-visible')) sfx('move')}}>
    {dimmed && info.busy && <button className="shade" onClick={showProgress}>
      <span>{info.progress}% · {t('Tocca per i dettagli','Tap for details')}</span>
    </button>}
    <Stars/>
    <header><strong>RAC <span>NATIVE</span></strong><small>ARM64　·　APK {info.apk}　/　KIT {info.kit}{info.ready && `　/　${t('GIOCO','GAME')} ${info.built}`}</small></header>
    <nav>{games.map((g,i)=><button disabled={info.busy} key={g.id} aria-current={index===i} onClick={()=>{ show("game"); document.querySelector("article")?.scrollTo(0,0); select(i) }}>
      <b>0{i+1}</b> {g.title}
      {info.games?.[i]==='update' && <em> ↑</em>}</button>)}</nav>
    <article>
      <div className="orbit">
        <Planet size={300} look={planet} spin={68}/>
        <small>{planet.system}　/　{planet.name}</small>
        {page==='game' && !info.busy && p && <div className="route">
          <progress value={Math.max(0,Math.min(100,p.percent))} max={100}/> <b>{p.percent}%</b>
          {visited.length>1 && <div>{visited.map(pl=><button key={pl.id} aria-current={planet.id===pl.id}
            onClick={()=>previewPlanet(pl.id)}>{pl.name}</button>)}</div>}
        </div>}
      </div>
      <div className="details">
        {page==='options'?<GameOptions game={game} chapter={info.chapter} gt={gt} t={t} home={home} override={info.autoScaleMax}/>:page==='prefs'?<>
          <small>RAC Native · Launcher</small>
          <h1>{t('Impostazioni','Settings')}</h1>
          <div className="settings">
            {option('lang',t('Lingua','Language'),{auto:t('Sistema','System'),it:'Italiano',en:'English'}[o.lang])}
            {option('scale',t('Interfaccia','Interface'),o.scale+'%')}
            {option('fullscreen',t('Schermo intero','Fullscreen'),o.fullscreen?'On':'Off')}
            {option('swap',t('Conferma / Indietro','Confirm / Back'),o.swap?'B / A':'A / B')}
            {option('sfx',t('Effetti','Effects'),o.sfx+'%')}
            {option('ambience',t('Ambiente','Ambience'),o.ambience+'%')}
            {option('keep',t('Backup per gioco','Backups per game'),o.keep)}
          </div>
          <div className="actions">{home}</div>
        </>:page==='cards'?<>
          <small>{game.title}</small>
          <h1>Memory card</h1>
          <p>{t('Copia automatica prima degli aggiornamenti e del ripristino. Le ultime','Automatic backup before updates and restores. The last')} {o.keep} {t('copie restano sul dispositivo. Esportale prima di disinstallare il launcher.','copies stay on this device. Export them before uninstalling the launcher.')}</p>
          <div className="actions">
            <button disabled={info.busy} className="primary" onClick={()=>Android.saveCard()}>{t('Crea backup','Back up now')}</button>
            {home}
          </div>
          <p className="notice" role="status">{info.cardBusy?t('Operazione in corso…','Working…'):info.cardStatus}</p>
          {info.cards?.length===0 && <p>{t('Ancora nessun backup','No backups yet')}</p>}
          {info.cards?.map(id=><div className="snapshot" key={id}>
            <span>{new Date(Number(id.slice(0,13))).toLocaleString(o.it?'it-IT':'en-GB')}
              <small>{{manual:t('Manuale','Manual'),restore:t('Prima del ripristino','Before restore'),update:t('Prima dell’aggiornamento','Before update')}[id.split('-')[1]]}</small>
            </span>
            <button onClick={()=>Android.exportCard(id)}>{t('Esporta ZIP','Export ZIP')}</button>
            <button onClick={()=>Android.restoreCard(id)}>{t('Ripristina','Restore')}</button>
          </div>)}
        </>:page==='updates'?<>
          <small>RAC Native · {info.playStore?'Google Play':'APK'} {info.apk}</small>
          <h1>{t('Aggiornamenti','Updates')}</h1>
          {info.playStore?<p>{t('Google Play gestisce gli aggiornamenti del launcher.','Google Play manages launcher updates.')}</p>:<>
            <p>{t('Controllo all’avvio, al massimo una volta al giorno. Android chiederà conferma prima di installare il nuovo APK.','Checks at launch, at most once a day. Android asks before installing an APK.')}</p>
            {info.available>0 && <p className="notice">APK {info.available} · {info.downloaded?t('Pronto da installare','Ready to install'):t('Disponibile','Available')}</p>}
            {info.updateMessage && <p role="status">{info.updateMessage}</p>}
            {info.download>0 && <progress max="100" value={info.download}/>}
          </>}
          <div className="actions">
            {info.available>0 && <button className="primary" disabled={info.checking} onClick={()=>Android.updates('get')}>{info.downloaded?t('Installa APK','Install APK'):t('Scarica APK','Download APK')}</button>}
            <button disabled={info.checking} onClick={()=>Android.updates('check')}>{info.playStore?t('Apri Google Play','Open Google Play'):t('Verifica ora','Check now')}</button>
            {!info.playStore && <button onClick={()=>Android.updates('mode')}>{modes[info.updateMode]}</button>}
            {home}
          </div>
        </>:page==='setup'?<>
          <small>{game.title} · {disc}</small>
          <h1>{t('Installazione','Setup')}</h1>
          <p>{t('Scegli una ISO personale. Il launcher verifica il disco e compila il gioco sul dispositivo. Lascia aperta la schermata.','Choose your own ISO. The launcher checks the disc and builds the game locally. Keep this screen open.')}</p>
          <div className="metrics"><span>{t('Spazio libero','Free space')}<b>{info.space} GiB</b></span>
            <span>{t('Nuova ISO','New ISO')}<b>{required} GiB</b></span>
            {info.hasDisc && <span>{t('ISO salvata','Saved ISO')}<b>{info.minimum} GiB</b></span>}
            {info.lastDuration>0 && <span>{t('Ultima build','Last build')}<b>{duration(info.lastDuration)}</b></span>}</div>
          {!canImport && <p className="warning">{t('Spazio insufficiente per importare una ISO.','Not enough space to import an ISO.')}</p>}
          {info.canRestore && <p>{t('Una nuova build sostituirà la versione di ripristino','Building again will replace the previous build')} ({info.previous}).</p>}
          <div className="actions">
            {info.hasDisc && <button className="primary" disabled={!canBuild} onClick={()=>Android.rebuild()}>{t('Compila da ISO salvata','Build from saved ISO')}</button>}
            <button className={info.hasDisc?'':'primary'} disabled={!canImport} onClick={()=>Android.install()}>{t('Scegli ISO','Choose ISO')}</button>
            {info.canRestore && <button onClick={()=>Android.restore()}>{t("Ripristina","Restore")} · {info.previous}</button>}
            {info.hasGameLog && index<3 && <button onClick={()=>Android.viewLog(true)}>{t('Registro partita','Game log')}</button>}
            {info.hasLog && <button onClick={()=>Android.viewLog(false)}>{t('Registro','View log')}</button>}
            {home}
          </div>
        </>:<>
        <small>{game.kicker}</small>
        <h1>{game.title}</h1>
        {info.packaged && info.supported ? <>
          {info.failure && !info.busy && <aside>
            <p className="warning">{info.failure==='load'?t('Android non ha potuto caricare il gioco.','Android could not load the game.'):info.failure==='anr'?t('Il gioco ha smesso di rispondere.','The game stopped responding.'):t('Il gioco si è chiuso per un errore.','The game crashed.')}
              {' '}{t('Puoi riprovare, modificare le opzioni o ricompilare dalla ISO.','Retry, adjust game options or rebuild from ISO.')}</p>
            <div className="actions">
              {info.hasGameLog && <button onClick={()=>Android.viewLog(true)}>{t('Registro partita','Game log')}</button>}
              {info.canRestore && <button onClick={()=>Android.restore()}>{t('Ripristina versione','Restore build')} {info.previous}</button>}
              <button onClick={()=>Android.dismissFailure()}>{t('Chiudi avviso','Dismiss')}</button>
            </div>
          </aside>}
          {info.interrupted && <p className="warning">{t("Setup interrotto. Riapri Installazione per riprovare.","Setup interrupted. Open Setup to try again.")}</p>}
          <p>{info.status || (info.outdated
            ? t('Nuovo pacchetto disponibile. Aggiorna il gioco dalla ISO salvata.','New kit available. Update the game from your saved ISO.')
            : info.ready ? t('Pronto per giocare','Ready to play')
            : t(`Scegli una ISO personale ${disc}. La preparazione avviene sul dispositivo.`,`Choose your own ${disc} ISO. Setup runs on this device.`))}</p>
          {p && !info.busy && <p className="played">{t('Ultima partita','Last played')} · {p.name||current.name}
            {p.slot>0 && ' · Slot '+p.slot}{p.playtime>0 && ' · '+duration(p.playtime)}</p>}
          {!info.busy && index===2 && info.built<15 && info.outdated && <p className="warning">{t('Aggiorna per correggere le trasparenze su Veldin.','Update to fix transparency on Veldin.')}</p>}
          {!info.busy && !info.vulkan13 && <p className="warning">{t('Android non segnala Vulkan 1.3. Il gioco potrebbe non avviarsi.','Android does not report Vulkan 1.3. The game may fail to start.')}</p>}
          {info.busy && <><div className="metrics"><b>{info.progress}%</b><span>{duration(elapsed)}</span></div>
            <progress max="100" value={info.progress || undefined}/>
            <div className="actions"><button onClick={()=>setDimmed(true)}>{t('Oscura schermo','Dim screen')}</button></div></>}
          <div className="actions">
            {info.ready && !info.busy && <button className="primary" onClick={()=>Android.play()}>{t('Gioca','Play')}</button>}
            {!info.busy && <button className={info.ready&&!info.outdated?'':'primary'} onClick={()=>open('setup')}>{info.outdated?t('Aggiorna gioco','Update game'):info.ready?t('Installazione','Setup'):t('Installa da ISO','Install from ISO')}</button>}
            {!info.busy && <button onClick={()=>Android.controls(!touch)}>{touch?'✓ Touchscreen':'Controller'}</button>}
            {!info.busy && <button onClick={()=>Android.editPad()}>{t("Configura touch","Edit touch controls")}</button>}
            {!info.busy && info.ready && index<3 && <button onClick={()=>open('options')}>{t('Opzioni di gioco','Game options')}</button>}
            {!info.busy && info.ready && index<3 && <button onClick={()=>open('cards')}>Memory card</button>}
            {!info.busy && index===0 && info.ready && <button onClick={()=>Android.cycleAutoScale()}>
              {t('Scala 3D','3D scale')} · {[t('Dal gioco','In-game'),'75%','50%'][info.autoScaleMax]}
            </button>}
            {!info.busy && index===3 && info.built>=8 && <button onClick={()=>Android.cycleAutoScale()}>
              {t('Scala auto','Auto scale')} · {info.autoScaleMax ? '≤ '+info.autoScaleMax+'×' : t('Finestra','Window')}
            </button>}
          </div>
        </>:<p>{info.packaged ? t('Questo capitolo richiede Android 13 o successivo.','This game requires Android 13 or later.') : t('Kit Android non incluso in questa anteprima','Android kit not included in this preview')}</p>}
        </>}
      </div>
    </article>
    <footer><small>{disc}　·　{index===1 || index===3 ? "Android 13+  ·  Vulkan 1.3" : "Vulkan 1.3"}</small>
      {!info.busy && page!=='prefs' && <button onClick={()=>open('prefs')}>{t('Impostazioni','Settings')}</button>}
      {!info.busy && page!=='updates' && <button className={info.available?'notice':''} onClick={()=>open('updates')}>{info.available?'↑ APK '+info.available:t('Aggiornamenti','Updates')}</button>}
      <small>{info.space} GiB {t('liberi','free')}</small></footer>
  </section>
}
createRoot(document.getElementById('root')).render(<Library/>)
