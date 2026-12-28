import {useEffect, useState} from 'react'
import {createRoot} from 'react-dom/client'
import '@fontsource/inter/latin-500.css'
import '@fontsource/space-grotesk/latin-600.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import {Planet} from '../../src/renderer/src/components/Planet'
import {Stars} from '../../src/renderer/src/components/Stars'
import './library.css'

const catalog = Object.values(import.meta.glob('../../games/*.json', {eager:true,import:'default'}))
  .sort((a,b)=>a.order-b.order)
const it = navigator.language.startsWith('it')
const t = (a,b) => it ? a : b
const duration = seconds => [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(n=>String(n).padStart(2,'0')).join(':')
const modes=[t('Manuale','Manual'),t('Verifica ogni giorno','Daily check'),t('Scarica su rete non a consumo','Download on unmetered networks')]
function Library() {
  const [page,show]=useState('game')
  const [elapsed,tick]=useState(0)
  const open = name => {
    show(name)
    requestAnimationFrame(()=>document.querySelector('article button:enabled')?.focus())
  }
  const select = i => Android.choose(i+1)
  const [info, setInfo] = useState({chapter:1, packaged:false, busy:false, ready:false, status:'', progress:0})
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
  const games=info.playStore?catalog.slice(0,3):catalog
  const index = Math.min(info.chapter-1,games.length-1)
  const disc = ['PAL / NTSC-U','NTSC-U 1.01','NTSC-U','NTSC-U'][index]
  const game = games[index], planet = game.planets[0]
  useEffect(()=>{
    window.renderState = state => {
      setInfo(state)
      toggle(state.touch)
      if(state.busy) show('game')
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
        document.querySelector('article button:enabled')?.focus(); return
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
  },[index,info.busy,page,games.length])
  const required=info.minimum+5
  const canImport=info.space>=required
  const canBuild=info.space>=info.minimum
  const home=<button onClick={()=>open('game')}>← {t('Libreria','Library')}</button>
  return <section style={{'--accent':game.accent}}>
    {dimmed && info.busy && <button className="shade" onClick={showProgress}>
      <span>{info.progress}% · {t('Tocca per i dettagli','Tap for details')}</span>
    </button>}
    <Stars/>
    <header><strong>RAC <span>NATIVE</span></strong><small>ARM64　·　APK {info.apk}　/　KIT {info.kit}{info.ready && `　/　${t('GIOCO','GAME')} ${info.built}`}</small></header>
    <nav>{games.map((g,i)=><button disabled={info.busy} key={g.id} aria-current={index===i} onClick={()=>{ show("game"); select(i) }}>
      <b>0{i+1}</b> {g.title}
      {info.games?.[i]==='update' && <em> ↑</em>}</button>)}</nav>
    <article>
      <div className="orbit"><Planet size={300} look={planet} spin={68}/><small>{planet.system}　/　{planet.name}</small></div>
      <div className="details">
        {page==='updates'?<>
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
            {info.hasLog && <button onClick={()=>Android.viewLog()}>{t('Registro','View log')}</button>}
            {home}
          </div>
        </>:<>
        <small>{game.kicker}</small>
        <h1>{game.title}</h1>
        {info.packaged && info.supported ? <>
          {info.interrupted && <p className="warning">{t("Setup interrotto. Riapri Installazione per riprovare.","Setup interrupted. Open Setup to try again.")}</p>}
          <p>{info.status || (info.outdated
            ? t('Nuovo pacchetto disponibile. Aggiorna il gioco dalla ISO salvata.','New kit available. Update the game from your saved ISO.')
            : info.ready ? t('Pronto per giocare','Ready to play')
            : t(`Scegli una ISO personale ${disc}. La preparazione avviene sul dispositivo.`,`Choose your own ${disc} ISO. Setup runs on this device.`))}</p>
          {!info.busy && index===2 && info.built<7 && info.outdated && <p className="warning">{t('Aggiorna per correggere lo schermo nero nel primo livello su Mali.','Update to fix the black screen in the first level on Mali.')}</p>}
          {!info.busy && !info.vulkan13 && <p className="warning">{t('Android non segnala Vulkan 1.3. Il gioco potrebbe non avviarsi.','Android does not report Vulkan 1.3. The game may fail to start.')}</p>}
          {info.busy && <><div className="metrics"><b>{info.progress}%</b><span>{duration(elapsed)}</span></div>
            <progress max="100" value={info.progress || undefined}/>
            <div className="actions"><button onClick={()=>setDimmed(true)}>{t('Oscura schermo','Dim screen')}</button></div></>}
          <div className="actions">
            {info.ready && !info.busy && <button className="primary" onClick={()=>Android.play()}>{t('Gioca','Play')}</button>}
            {!info.busy && <button className={info.ready&&!info.outdated?'':'primary'} onClick={()=>open('setup')}>{info.outdated?t('Aggiorna gioco','Update game'):info.ready?t('Installazione','Setup'):t('Installa da ISO','Install from ISO')}</button>}
            {!info.busy && <button onClick={()=>Android.controls(!touch)}>{touch?'✓ Touchscreen':'Controller'}</button>}
            {!info.busy && <button onClick={()=>Android.editPad()}>{t("Configura touch","Edit touch controls")}</button>}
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
    <footer><small>{disc}　·　{index===1 || index===3 ? "Android 13+  ·  Vulkan 1.3" : "Vulkan 1.3"}</small>{!info.busy && page!=='updates' && <button className={info.available?'notice':''} onClick={()=>open('updates')}>{info.available?'↑ APK '+info.available:t('Aggiornamenti','Updates')}</button>}<small>{info.space} GiB {t('liberi','free')}</small></footer>
  </section>
}
createRoot(document.getElementById('root')).render(<Library/>)
