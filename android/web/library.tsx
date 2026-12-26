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
  const [index, select] = useState(0)
  const [info, setInfo] = useState({busy:false, ready:false, status:'', progress:0})
  const [touch, toggle] = useState(true)
  const game = games[index], planet = game.planets[0]
  useEffect(()=>{
    window.renderState = state => { setInfo(state); toggle(state.touch) }
    Android.refresh()
  },[])
  useEffect(()=>{
    window.pad = key => {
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
  },[index])
  return <section style={{'--accent':game.accent}}>
    <Stars/>
    <header><strong>RAC <span>NATIVE</span></strong><small>ANDROID　/　ARM64</small></header>
    <nav>{games.map((g,i)=><button key={g.id} aria-current={index===i} onClick={()=>select(i)}>
      <b>0{i+1}</b> {g.title}</button>)}</nav>
    <article>
      <div className="orbit"><Planet size={300} look={planet} spin={68}/><small>{planet.system}　/　{planet.name}</small></div>
      <div className="details">
        <small>{game.kicker}</small>
        <h1>{game.title}</h1>
        {index===0 ? <>
          <p>{info.status || (info.outdated?t('Nuovo pacchetto disponibile. Aggiorna RAC1 dalla ISO salvata.','New kit available. Update RAC1 from your saved ISO.'):info.ready?t('Pronto per giocare','Ready to play'):t('Scegli una ISO personale PAL o NTSC-U. La preparazione avviene sul dispositivo.','Choose your own PAL or NTSC-U ISO. Setup runs on this device.'))}</p>
          {info.busy && <progress max="100" value={info.progress || undefined}/>}
          <div className="actions">
            {info.ready && !info.busy && <button className="primary" onClick={()=>Android.play()}>{t('Gioca','Play')}</button>}
            {!info.busy && <button className={info.ready?'':'primary'} onClick={()=>Android.install()}>{info.ready?t('Cambia ISO','Change ISO'):t('Installa da ISO','Install from ISO')}</button>}
            {info.hasDisc && !info.busy && <button onClick={()=>Android.rebuild()}>{info.ready?t('Aggiorna','Update'):t('Riprova','Retry')}</button>}
            {!info.busy && <button onClick={()=>Android.controls(!touch)}>{touch?'✓ Touchscreen':'Controller'}</button>}
            {!info.busy && <button onClick={()=>Android.updates()}>{info.available?t('Apri release','Open releases'):t('Cerca aggiornamenti APK','Check for APK updates')}</button>}
          </div>
        </>:<p>{t('Port Android in programma','Android port planned')}</p>}
      </div>
    </article>
    <footer><small>{game.disc.serial}　·　{game.disc.region}</small><small>{info.space} GB {t('liberi','free')}</small></footer>
  </section>
}
createRoot(document.getElementById('root')).render(<Library/>)
