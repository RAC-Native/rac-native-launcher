import {useEffect, useState} from 'react'
import {createRoot} from 'react-dom/client'
import '@fontsource/inter/latin-500.css'
import '@fontsource/space-grotesk/latin-600.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import {Planet} from '../../src/renderer/src/components/Planet'
import {Stars} from '../../src/renderer/src/components/Stars'
import './library.css'

const games = Object.values(import.meta.glob('../../games/*.json', {eager:true,import:'default'}))
  .sort((a,b)=>a.order-b.order)
const it = navigator.language.startsWith('it')
const t = (a,b) => it ? a : b
function Library() {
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
  const index = info.chapter-1
  const disc = ['PAL / NTSC-U','NTSC-U 1.01','NTSC-U','NTSC-U'][index]
  const game = games[index], planet = game.planets[0]
  useEffect(()=>{
    window.renderState = state => { setInfo(state); toggle(state.touch) }
    Android.refresh()
  },[])
  useEffect(()=>{
    window.pad = key => {
      if (info.busy) { showProgress(); return }
      const row = Array.from(document.querySelectorAll('button:enabled'))
      const i = row.indexOf(document.activeElement)
      if (key==='ok') (row[i]??row[index])?.click()
      else if (key==='back') {if (i>=games.length) row[index].focus(); else Android.back()}
      else if (key==='down') row[games.length]?.focus()
      else if (key==='up') row[index].focus()
      else {
        const d=key==='left'?-1:1
        if(i<games.length) {
          const n=((i<0?index:i)+d+games.length)%games.length
          select(n); row[n].focus()
        } else row[games.length+(i-games.length+d+row.length-games.length)%(row.length-games.length)]?.focus()
      }
    }
  },[index,info.busy])
  return <section style={{'--accent':game.accent}}>
    {dimmed && info.busy && <button className="shade" onClick={showProgress}>
      <span>{info.progress}% · {t('Tocca per i dettagli','Tap for details')}</span>
    </button>}
    <Stars/>
    <header><strong>RAC <span>NATIVE</span></strong><small>ARM64　·　APK {info.apk}　/　KIT {info.kit}{info.ready && `　/　${t('GIOCO','GAME')} ${info.built}`}</small></header>
    <nav>{games.map((g,i)=><button aria-disabled={info.busy} key={g.id} aria-current={index===i} onClick={()=>select(i)}>
      <b>0{i+1}</b> {g.title}</button>)}</nav>
    <article>
      <div className="orbit"><Planet size={300} look={planet} spin={68}/><small>{planet.system}　/　{planet.name}</small></div>
      <div className="details">
        <small>{game.kicker}</small>
        <h1>{game.title}</h1>
        {info.packaged && info.supported ? <>
          <p>{info.status || (info.outdated
            ? t('Nuovo pacchetto disponibile. Aggiorna il gioco dalla ISO salvata.','New kit available. Update the game from your saved ISO.')
            : info.ready ? t('Pronto per giocare','Ready to play')
            : t(`Scegli una ISO personale ${disc}. La preparazione avviene sul dispositivo.`,`Choose your own ${disc} ISO. Setup runs on this device.`))}</p>
          {!info.busy && index===2 && info.built<7 && info.outdated && <p className="warning">{t('Aggiorna per correggere lo schermo nero nel primo livello su Mali.','Update to fix the black screen in the first level on Mali.')}</p>}
          {!info.busy && !info.vulkan13 && <p className="warning">{t('Android non segnala Vulkan 1.3. Il gioco potrebbe non avviarsi.','Android does not report Vulkan 1.3. The game may fail to start.')}</p>}
          {info.busy && <><progress max="100" value={info.progress || undefined}/>
            <div className="actions"><button onClick={()=>setDimmed(true)}>{t('Oscura schermo','Dim screen')}</button></div></>}
          <div className="actions">
            {info.ready && !info.busy && <button className="primary" onClick={()=>Android.play()}>{t('Gioca','Play')}</button>}
            {!info.busy && <button className={info.ready?'':'primary'} onClick={()=>Android.install()}>{info.ready?t('Cambia ISO','Change ISO'):t('Installa da ISO','Install from ISO')}</button>}
            {info.hasDisc && !info.busy && <button onClick={()=>Android.rebuild()}>{info.ready?t('Aggiorna','Update'):t('Riprova','Retry')}</button>}
            {!info.busy && <button onClick={()=>Android.controls(!touch)}>{touch?'✓ Touchscreen':'Controller'}</button>}
            {!info.busy && <button onClick={()=>Android.editPad()}>{t("Configura touch","Edit touch controls")}</button>}
            {!info.busy && index===3 && info.built>=8 && <button onClick={()=>Android.cycleAutoScale()}>
              {t('Scala auto','Auto scale')} · {info.autoScaleMax ? '≤ '+info.autoScaleMax+'×' : t('Finestra','Window')}
            </button>}
            {!info.busy && info.canRestore && <button onClick={()=>Android.restore()}>{t("Cambia versione","Switch build")}</button>}
            {!info.busy && <button onClick={()=>Android.updates()}>{info.available?t('Apri release','Open releases'):t('Cerca aggiornamenti APK','Check for APK updates')}</button>}
          </div>
        </>:<p>{info.packaged ? t('Questo capitolo richiede Android 13 o successivo.','This game requires Android 13 or later.') : t('Kit Android non incluso in questa anteprima','Android kit not included in this preview')}</p>}
      </div>
    </article>
    <footer><small>{disc}　·　{index===1 || index===3 ? "Android 13+  ·  Vulkan 1.3" : "Vulkan 1.3"}</small><small>{info.space} GB {t('liberi','free')}</small></footer>
  </section>
}
createRoot(document.getElementById('root')).render(<Library/>)
