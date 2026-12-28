# Android • piano di lavoro

Il ramo Android corrente dei sei repository è `port/android-next`. Confrontarlo spesso con `origin/dev`. I backup `port/android` e `port/android-shared-engine` restano dove sono. Evitare di riscrivere la storia pubblicata. PR distinte verso dev, prima il motore, poi i giochi. Nessun tag del motore. Mantenere il pin dei giochi fino a una release condivisa. Per i test usare RAC_ENGINE_DIR. Coordinare le modifiche a Display e alla scelta del renderer con il lavoro già in corso.

1. **Launcher**. Riutilizzare catalogo, pianeti e font del launcher. Selezione ISO con il selettore di sistema, verifica del disco e dello spazio, avanzamento ed errori leggibili. Verificare tasti direzionali, conferma, indietro, levetta e touch. Cartelle private separate dalla vecchia installazione.
2. **Build locale**. Fornire strumenti ARM64 e codice del port senza dati di gioco. Sul tablet estrarre e verificare il disco, eseguire i generatori di RAC1, compilare la parte dipendente dalla ISO, collegare al motore e preparare i dati. Installazione in staging, attivazione solo a successo. Riprovare dopo interruzione, preservare salvataggi e versione precedente. Aggiornamenti da pacchetti firmati, in futuro prodotti da main dopo il merge e la verifica delle versioni.
3. **RAC1**. Trasferire il supporto Android della 0.8.3 al motore condiviso e alle API di dev. Verificare Vulkan su Mali, sospensione e ripresa, audio, font, impostazioni, salvataggi e ritorno al launcher. Tenere attivo il multiplayer.
4. **Input**. Affiancare Touchscreen a tastiera e controller. Due stick, croce, quattro pulsanti, dorsali, grilletti, L3/R3, Start e Select. Verificare pressioni simultanee e rilascio alla perdita del focus.
5. **Rete**. Confrontare versione del protocollo, impronte, seriali e stato di gioco. Provare host e join LAN e relay, cambio pianeta e riconnessione su Linux, Windows e macOS. Wii U in seguito. Una compilazione con rete abilitata non dimostra l'interoperabilità.
6. **Altri capitoli**. Riutilizzare launcher, supporto di piattaforma e input in RAC2, RAC3 e Deadlocked, uno alla volta. Abilitare installazione per ogni titolo dopo prove con il suo setup e i suoi dischi.
7. **Prima della beta**. Build pulite Android e desktop, regressioni dei test del motore e del launcher, installazione da zero senza PC, aggiornamento interrotto e ripristino, verifica licenze degli strumenti, firma e distribuzione. Nessuna pubblicazione automatica.

## Anteprima 15 · 28 dicembre 2026

Nel controllo remoto del pomeriggio il launcher include dev 516473c, il motore e7b5bcc, RAC1 60534fa, RAC2 ac8cd6e e RAC3 4be7e45. Il motore di dev resta 0.1.34. L’integrazione del ramo correttivo 0.1.35 per RAC2 cambia solo il changelog del motore di dev. Rami Android verificati su GitHub, senza modifiche ai rami di destinazione e senza nuovi tag. Deadlocked resta sospeso. L’APK di prova privato contiene ancora il suo kit 10.

### Launcher e installazione

- La libreria mostra i progressi comunicati dal gioco, i pianeti visitati e il tempo di gioco. Le opzioni di gioco derivano dal catalogo PC. Sono disponibili 36 voci per RAC1, 24 per RAC2 e 29 per RAC3. Le opzioni specifiche delle finestre PC e del renderer sono escluse. Le preferenze del launcher comprendono lingua italiana o inglese, schermo intero, scala del testo, suoni, inversione A/B e numero di backup.
- I backup locali della memory card sono separati per capitolo, manuali o automatici prima del cambio di build e del ripristino dei salvataggi. Esportazione ZIP tramite il selettore di Android. Il ripristino prepara una cartella separata e conserva una copia della situazione precedente. Verificate su dati di prova la sostituzione, la copia preventiva e la ripresa dopo interruzione. Nessun ripristino sui salvataggi personali.
- Prima dell’avvio e del cambio di versione il launcher controlla il formato della libreria. La diagnostica distingue un caricamento fallito dagli arresti anomali segnalati da Android. La prova su emulatore con libreria troncata lascia il launcher utilizzabile. Resta da verificare un arresto nativo reale e il caso ANR. Nessun cambio automatico del renderer.
- Su emulatore il controllo dell’APK di aggiornamento ha accettato un pacchetto di test valido. Ha respinto certificato diverso, digest errato, codice versione discordante, nome del pacchetto diverso e downgrade. Per la prova completa di download e installazione serve un vero aggiornamento successivo. Verificata anche la variante Play senza installazione di APK esterni e senza il quarto kit. Nessuna pubblicazione sullo Store.

### Prove su SM-X820

Il launcher è stato azionato tramite strumentazione Android sul tablet in blocco schermo, sempre usando le ISO salvate. I tempi includono la verifica e il riutilizzo degli oggetti compatibili. Una prima installazione è sensibilmente più lunga.

| Gioco | Kit attivo | Ripristino | Aggiornamento | Oggetti riutilizzati |
| --- | ---: | ---: | ---: | ---: |
| RAC1 | 15 | 12 | 59 s | 14 |
| RAC2 | 15 | 13 | 10 s | 393 |
| RAC3 | 15 | 13 | 89 s | 132 |

RAC1 ha confrontato tutti i 2.058.000 settori con la ISO. I nove file della memory card coincidono byte per byte con quelli della copia automatica. Le tre librerie attivate corrispondono alle rispettive build di prova e sono presenti le tre versioni di ripristino. APK di sviluppo arm64 diretto con SHA-256 `4c458994a71cb31e213a85d6ec6524947d519314701b90c824183473d2878e06`.

**RAC1** · Dieci passaggi Vulkan fuori schermo da 1.200 fotogrammi a Veldin, 1280×720, audio disattivato, marcia avanti e due catture per ogni prova. Media degli ultimi due intervalli riportati dal profiler, 120 frame ciascuno, in millisecondi per frame dell’host. Le prove arrivano alla stessa posizione del protagonista.

| Scala 3D | Esecuzione seriale | Simulazione e rendering in parallelo |
| --- | --- | --- |
| 100% | 19,36 e 19,32 | 9,48 e 10,40 |
| 75% | 19,72 e 19,80 | 9,88 |
| 50% | 20,73 e 19,23 | 9,61 |

Il parallelismo è normalmente già attivo con la finestra. Non emerge un vantaggio costante dal ridurre la scala in questo percorso. Conservata la scelta del gioco. Non dedurre gli FPS sul display da questa misura. Ripetere su schermo con audio, input e sessioni lunghe.

**Multiplayer di RAC1** · Build 0.9.2, stessa impronta della simulazione `cbe0521ce418fc13`, LAN senza relay fra Linux x86-64 e tablet ARM64. Prova con Linux host, ultimi contatori su entrambi a 3.000 tick con zero desincronizzazioni. In senso inverso, con movimento e salto dopo l’ingresso, ultimi contatori a 2.400 tick con zero desincronizzazioni. L’host termina al limite di frame previsto e il client continua offline. Due prove interrotte sono escluse. Android ha tolto la rete al processo in background avviato da shell dopo 178 tick. Le prove successive hanno usato la strumentazione Android. In un tentativo con Android host il personaggio è caduto durante l’ingresso e il livello si è ricaricato, cambiando lo stato da trasferire. Il gioco ha escluso il client per proteggere la sincronizzazione. Ho riprodotto la stessa esclusione tra due processi Linux x86-64 sulla stessa macchina. Il problema si trova nel percorso condiviso di RAC1. Conservare il controllo che scarta lo stato superato. Valutare un nuovo tentativo di sincronizzazione quando il livello torna stabile.

Per riprodurre la caduta in locale avviare due copie Linux con la stessa ISO e profili di prova separati, entrambe con `RAC1_HEADLESS=1 RAC1_NET_AUTO_DRIVER=heroes RAC1_NET_SYNCED=1 RAC1_NET_DROP_IN=1 RAC1_NET_AUTO_PLAYERS=2 RAC1_NET_AUTO_AT=1200 RAC1_FRAMES=2000 RAC1_NET_RELAY="" RAC1_NO_AUDIO=1`. Sul client usare `RAC1_NET_AUTO=join:127.0.0.1:47583`, sull’host `RAC1_NET_AUTO=host:47583 RAC1_SIM_INPUT=forward`. L’host cade intorno al frame 1380. Dopo il caricamento il log di `host_serve` riporta `start membership or load changed`. Nella prova di controllo il tablet host ha usato `RAC1_SIM_INPUT='seq:1620-1790:ly=-1;1720+5:x;2050-2120:lx=1;2150+4:s'` con 3.650 frame. Il collegamento è rimasto attivo fino alla chiusura dell’host.

**RAC2** · Boot di prova sulla libreria 0.2.3 ricostruita, 2.400 vsync, codice di uscita 0, decodifica MPEG-2. Verificare Joba in partita e misurare una sequenza ripetibile.

**RAC3** · Su Vulkan senza dual-source blending il mondo e il percorso GS conservano il byte alpha originale separatamente dal fattore RGB. Verificati 4.800 frame a Veldin su Mali. Il terreno non lascia più trasparire la scena precedente. Controllati anche la pausa e il ritorno al gioco. Estendere la prova ad altri pianeti e GPU.

### In sospeso prima della parità

Verificare fisicamente i tre giochi con controller, tocco e ripresa dopo sospensione. Misurare prestazioni a schermo acceso e temperature nel tempo. Provare partite complete con Windows e macOS nativi, relay e rientro dopo un cambio livello. Continuare con RAC2 e RAC3. Verificare installazione pulita, requisiti Play e firma prima di qualsiasi beta. Restano valide le limitazioni dei capitoli indicate sotto quando non superate dalle prove più recenti.

## Anteprima 14 · 28 dicembre 2026, pomeriggio

**Ordine corrente** — completare il launcher, quindi lavorare sulle prestazioni di RAC1, RAC2 e RAC3, in quest’ordine. Deadlocked è sospeso fino alla stabilizzazione desktop. Rimane disponibile con il vecchio kit 10 solo nell’APK di prova privato già preparato per il tablet. Le nuove build standard escludono il quarto kit. Nessuna pubblicazione o modifica a dev, main e tag del motore.

Il controllo remoto di questo pomeriggio conferma che i cinque rami attivi includono i rispettivi dev. Il motore 0.1.34 è integrato in da6107b (dev 6c42bf7), il launcher in 090b80a (dev 516473c), RAC1 in b064fe8d (dev 60534fa8), RAC2 in bf87e1b (dev a565cba) e RAC3 in 2019a6d (dev 4be7e45). La domanda di recupero GLFW dei giochi desktop resta fuori dal percorso Android di RAC1 e RAC3, che usano Vulkan. Resta da progettare il recupero su Android con l’interfaccia nativa.

### Prove dal launcher sul Samsung SM-X820

| Gioco | APK durante il setup | Kit attivo | Ripristino | Aggiornamento dalla ISO salvata |
| --- | ---: | ---: | ---: | ---: |
| RAC1 | 12 | 12 | 9 | 2 min 13 s |
| RAC2 | 14 | 13 | 9 | 9 s |
| RAC3 | 14 | 13 | 9 | 1 min 18 s |

I tempi vanno dall’avvio del setup all’attivazione, con ISO già copiata. L’APK 14 installato ha SHA-256 `0199d8950759e489b1fa80f43445f316d987052c425586b3d96e8b2bc136da30`. ISO e salvataggi restano privati. RAC1 ha compilato 14 unità e confrontato tutti i 2.058.000 settori. RAC2 e RAC3 hanno riutilizzato rispettivamente 393 e 132 oggetti verificati dopo il controllo delle versioni compatibili dell’installer. La prima compilazione da zero richiede ancora molto più tempo. L’oscuramento ha nascosto anche la barra di navigazione del tablet.

RAC1 ha eseguito la stessa sequenza iniziale senza input con tre scale 3D. Medie dei primi cinque intervalli da 10 secondi riportati dal gioco, inclusi filmati e menu. A 100% si osservano 54,86 presentazioni/s, a 75% 54,24 e a 50% 54,08. Una sola esecuzione per scala. Nessun vantaggio dimostrato nella sequenza. Ripristinata la scelta del gioco. Prossima misura su un percorso in partita a parità di salvataggio, con tempi CPU, attese e GPU separati ove disponibili.

RAC2 ha riprodotto i filmati, recepito Start e aperto le opzioni con il tocco. Su RAC3 sono verificati l’avvio con interfaccia e il primo filmato. La prova Vulkan separata di 4.800 frame termina con codice 0. Su Veldin ai frame 4.200 e 4.750 è ancora visibile la sovrapposizione osservata nel kit 9.

### Aggiornamenti e prossime verifiche

- Nel pacchetto diretto il controllo è manuale di default. Si possono attivare il controllo quotidiano all’avvio e lo scaricamento automatico su rete non a consumo. Android conferma l’installazione. La ricerca reale su GitHub ha funzionato. Provare download, firma valida, firma errata e installazione completa quando sarà disponibile un APK successivo con la stessa firma.
- Il prototipo Play delega gli aggiornamenti allo Store ed esclude il permesso di installazione, il quarto kit e i relativi strumenti. Verificare requisiti SDK, produzione e firma del bundle, licenze e compatibilità della generazione locale di librerie native con le regole dello Store.
- Superati 30 test Python, test Java sui metadati degli aggiornamenti, 39 test desktop del launcher (uno specifico per Windows saltato), 47 test di rete e un test di avvio sicuro su Linux. Sul tablet sono passate 43 prove di rete, incluse 10 di condivisione dello schermo su rete simulata. Le verifiche di rete isolate non sostituiscono le partite complete con client aggiornati. Ripetere le sessioni reali, i test di lunga durata e quelli con controller fisico.

## Anteprima 10 · 28 dicembre 2026

APK di debug ARM64 installato sul Samsung SM-X820, impronta verificata dopo l’installazione. I kit hanno ora una revisione distinta dall’APK. Le build in prova sono state prodotte sul tablet dalle ISO private, avviando gli installer del launcher via ADB in cartelle separate. Lo schermo era bloccato. L’attivazione è stata eseguita via ADB conservando lo slot attivo come ripristino. Resta da ripetere l’intero percorso dall’interfaccia della 10.

| Gioco | Kit attivo | Ripristino | Prima build misurata | Seconda con cache | Oggetti in cache |
| --- | ---: | ---: | ---: | ---: | ---: |
| RAC1 | 9 | 8 | 2 min 49 s | — | — |
| RAC2 | 9 | 7 | 28 min 24 s | 11 s | 134 MiB |
| RAC3 | 9 | 7 | 2 h 2 min 59 s | 1 min 50 s | 265 MiB |
| Deadlocked | 10 | 9 | 37 min 47 s | 16 s | 163 MiB |

I tempi includono la verifica del disco già copiato. RAC1 aggiorna dall’installazione precedente. Gli altri tre giochi hanno compilato da zero, poi riutilizzato gli oggetti verificati con lo stesso installer. I processi si sono parzialmente sovrapposti. Per ciascuno dei tre titoli, i due manifest e le impronte SHA-256 dei due eseguibili coincidono. Cambiare installer, compilatore o disco può richiedere una nuova compilazione. Anche a kit invariato, il passaggio dall’APK 9 al 10 cambia l’installer SDL e può invalidare la cache al successivo aggiornamento manuale.

### Deadlocked

Nel tutorial senza finestra, stessi input e stesso fotogramma di controllo (8.790) dopo 8.800 frame. Le misure usano i 200 frame finali. Le colonne riportano i tempi medi complessivi delle fasi del gioco e del GS, incluse le attese. Non sono misure isolate del tempo GPU né FPS a schermo.

| Kit locale | 1× | 4× |
| --- | ---: | ---: |
| 9 | 160,5 ms | 165,6 ms |
| 10 | 112,2 ms | 151,0 ms |

A 1× il tempo scende del 30% circa, con il fotogramma di controllo identico byte per byte. Nella 9, senza rendering restavano circa 104 ms. La 10 suddivide i due file generati più grandi, compila con ottimizzazioni e unisce i risultati in due oggetti rilocabili. Il limite di scala è facoltativo. Ripetere le misure nella finestra SDL, in altre scene e a parità di carico.

### RAC3 su Mali

La build locale del kit 9 ha completato 4.800 frame senza finestra, con ingresso nel livello, pausa e ripresa. Su Veldin ai frame 4.200 e 4.750 rimane sovrapposta una parte dell’immagine precedente. Il difetto persiste disattivando le ottimizzazioni Vulkan provate. Una variante diagnostica che usa il fattore GS anche durante le scritture del canale alfa sovraespone la scena al frame 4.200. È stata esclusa dall’APK. Verificare separatamente i passaggi di composizione che devono conservare l’alfa sul dispositivo senza dualSrcBlend.

### Controlli prima di una beta

- Verificati 25 test Python (installer, generazione in parti e campionamento ADB), test del layout e del pad. Sul tablet 43 prove di rete del motore, incluse le dieci prove di condivisione dello schermo su rete simulata. I test su Linux e le sessioni con Win64 sotto Wine sono descritti sotto.
- Provare l’interfaccia del nuovo APK, compresa la barra di sistema durante l’oscuramento, il selettore ISO e il cambio versione. Confermare audio e video, trasparenze di RAC3, tempi di ingresso in partita di RAC2, temperature in partite prolungate, salvataggi e controller fisici.
- Ripetere i test multiplayer su Windows e macOS nativi, con scambio dei ruoli, relay e riconnessione per ogni gioco supportato. Le prove del motore non bastano per convalidare un gioco.
- Le misure riguardano il motore 5d3d18d, RAC1 11f4295d, RAC2 051cdbb, RAC3 fa91d67, Deadlocked 35cb382 e il launcher 480d3e3. Durante la prova sono avanzati il motore e i quattro giochi su dev. Riesaminare le nuove modifiche a safe mode e grafica di RAC1 con particolare attenzione a CMakeLists.txt, graphics.cpp e orig_main.cpp. Mantenere i rami pubblicati e separare il lavoro di integrazione dalla verifica della release.

## Anteprima di sviluppo 9 · 27 dicembre 2026

Nessuna release. I sei rami sono separati da dev e main. Per questo giro il motore è basato su 97af2f7 e Deadlocked include il nuovo dev 06c72cc. Il confronto con dev va ripetuto prima del checkpoint. Nessun tag del motore.

### Verifiche sul Samsung SM-X820

| Area | Risultato | Limite della prova |
| --- | --- | --- |
| Prestazioni | Deadlocked, tutorial, stesso percorso di 7.720 frame con l’anteprima 7. Sui 170 frame finali, 1× ha richiesto 46,4 ms di logica e 93,1 ms nella fase GS. A 4× i valori erano 48,3 e 151,6 ms. Sullo schermo circa 7 presentazioni/s a 1× e 5–6 a 4×. | La fase GS comprende le attese. Il contatore GPU separato non era disponibile. Il campione a 4× è in parte sovrapposto alla prova di RAC2. Ripetere sul dev più recente. |
| Grafica | Nel launcher la scala automatica di Deadlocked può essere limitata a 1× o 2×. La scelta manuale nel gioco prevale. Per RAC3 i 17 shader Android a sorgente singola usano il fattore GS quando il canale alfa è protetto da scrittura. | Servono confronti immagine per immagine nelle stesse scene. Resta il caso in cui occorre anche scrivere il canale alfa. |
| Filmati | Decoder MPEG-2 integrato nei quattro kit. RAC1 con interfaccia ha completato le 436 immagini del primo filmato. In modalità senza finestra RAC2 ha raggiunto 1.200 vsync, RAC3 e Deadlocked 1.400 frame, con lettura dei filmati dai dischi. | Verificare audio, sottotitoli, salto e ritorno al gioco in tutti i capitoli. |
| Rete | RAC1 anteprima 8, Linux host e tablet ospite su Veldin. Movimento, salto e croce touch, 6.000 frame riportati da entrambi, zero desincronizzazioni. Il primo host a durata ridotta è scaduto durante l'introduzione. | Verificare anche la direzione inversa, il cambio di livello e le riconnessioni. |
| Motore | 47 test su Linux, 14 sul tablet. Otto sessioni del banco prova da 300 tick ciascuna, lockstep e rollback con entrambi i ruoli, contro Linux e Win64 sotto Wine. Log uguali. | Per Windows nativo e macOS servono ancora prove effettive. Non estendere il risultato del banco prova ai giochi. |
| Launcher | 19 test degli installer. Sul tablet, modulo di prova compilato, recuperato, ricompilato dopo danneggiamento e ricollegato nel secondo slot. Aggiornamento di RAC1, ritorno alla versione precedente e ripristino provati con l’anteprima 8. | Verificare anche interruzione reale, spazio esaurito, cambio ISO e salvataggi su una copia di prova. |
| Comandi | Editor del layout verificato sul tablet con spostamento, dimensione, opacità, riapertura e reset. Test del pad SDL e dei tocchi brevi superati. Rilevamento dei dispositivi aggiornato in RAC1, vibrazione implementata per il pad principale in RAC1 e con SDL negli altri capitoli. | Verificare con pad USB e Bluetooth reali, incluso il distacco durante la vibrazione. |

### Ordine di lavoro per il prossimo controllo

1. Confermare tempi e stabilità del percorso ISO completo. Ripetere gli aggiornamenti con cache e cronometrare separatamente generazione, collegamento ed esportazione. Misurare il primo caricamento di RAC2.
2. Confrontare le scene pesanti a parità di salvataggio, rendering e temperatura. Registrare i dati disponibili con `android/sample_device.py`. Verificare le trasparenze su Mali e su un secondo dispositivo.
3. Provare sessioni prolungate, sospensione, ripresa, salvataggi, controller ed eventi simultanei. Completare la matrice rete per titolo, sistema, ruoli e relay.
4. Rivalutare insieme lo stato prima di preparare la beta. Mantenere separati motore e giochi.

## Diario delle verifiche precedenti

## Verifiche della prima anteprima · 26 dicembre 2026

| Area | Esito | Prossima prova |
| --- | --- | --- |
| Branch | Sei worktree locali da dev. Motore e giochi separati. Conservati i riferimenti precedenti di RAC1. | Prima di ogni PR controllare origin/dev, fare rebase e ripetere i test su entrambi i sistemi con gli stessi sorgenti. |
| Launcher | Samsung SM-X820, Android 16, ARM64. Selettore di sistema, installazione PAL 2.00, avvio e aggiornamento dalla copia privata. Un errore di compilazione ha lasciato giocabile la versione attiva. | Interrompere durante ogni fase, provare poco spazio e cambio disco. Migliorare i tempi di compilazione e tradurre i messaggi nativi. |
| Dati | 6.830 file estratti e 2.058.000 settori confrontati. Clang e LLD sul tablet, 22 unità generate. L'APK include il port nativo precompilato. | Ripetere con NTSC-U e altre revisioni supportate. Verificare anche la generazione dei pacchetti in CI prima della distribuzione. |
| Gioco | RAC1 0.9.2 da dev. Vulkan 1.3 su Mali, menu italiani, font HD, Veldin, sospensione e ritorno ai controlli. | Decoder MPEG-2, test prolungato di audio, batteria, salvataggi e cambio di livello, altri dispositivi e GPU. |
| Input | Touch attivo dal launcher. In gioco aprire Opzioni → Controlli → Tasti → Dispositivo → Touchscreen. Verificati Start, croce, conferma, indietro, R1 e levetta sinistra. Provati eventi gamepad Android via ADB. | Pad fisico USB e Bluetooth, pressioni simultanee, tasti rimappati e feedback. |
| Test | Launcher desktop 39 superati e uno saltato. Quattro test dell'installer. Motore 37 test di rete su Linux e sette su Android. Fra i due sistemi 4 sessioni del banco prova da 300 tick, lockstep e rollback, entrambi come host, zero desincronizzazioni. | Automatizzare su ogni aggiornamento del motore. |
| Co-op | Lista HTTPS letta dal tablet. LAN scoperta e sala raggiunta. Riprodotto anche su Linux il rifiuto iniziale della sincronizzazione. Corretto in RAC1, commit separato a9b69550, e aggiunto tools/net/test_coop_start.py con volumi diversi sui due client. | Ripetere il test con Windows e macOS e poi via relay. Non forzare la compatibilità con ID di simulazione diversi. |
| Pacchetti | Controllo manuale delle release Android, installazione APK tramite il sistema e successiva ricompilazione tramite Aggiorna. | Definire firma e canale beta, controllare le licenze, verificare gli aggiornamenti reali. Passare alla produzione da main dopo il merge. |
| Altri capitoli | RAC2, RAC3 e Deadlocked presenti nel catalogo. Branch predisposti, installazione disabilitata. | Per ciascuno adattare setup, build e host, poi input e rete. Riutilizzare le API del motore condiviso. |

### Prova in partita

Con motore a23adaf e RAC1 a9b69550, Linux x86-64 ha ospitato una Co-op LAN su Veldin. Il tablet ARM64 è entrato dal menu iniziale. I due log riportano la stessa impronta d6b0b25d4174b3d4, il trasferimento di 659 pagine e 4.200 frame di simulazione con zero desincronizzazioni. Il secondo giocatore ha usato il pad virtuale. Sono presenti attese di rete da misurare su sessioni più lunghe. Per ripetere il test seguire ports/android/README.md nel repository RAC1, impostando RAC1_NET_AUTO_AT=1200 e RAC1_FRAMES=9999.

Questa verifica vale per due build dagli stessi sorgenti e dalla stessa revisione PAL. Restano aperti host Android in una partita completa, sessioni via relay, riconnessione, passaggi fra pianeti, altre piattaforme e compatibilità con release diverse.

## Anteprima 4 · 26 dicembre 2026

- Corretto il blocco passando a Gamepad senza controller. Sul Samsung SM-X820 il menu resta utilizzabile dopo più cambi di dispositivo e dopo sospensione e ripresa. Da verificare collegamento e scollegamento di un pad fisico.
- Tocco diretto su titolo, griglia delle opzioni, schede di stile e controlli. Alcune pagine online richiedono ancora i tasti virtuali per la conferma. Verificare anche la pausa privata in co-op e le aree di tocco della lista LAN.
- Su Veldin la croce virtuale attiva lo spostamento laterale in Moderno con entrambe le visuali e in Blocco spostamento anche con la chiave. In Terza persona resta il movimento normale. La levetta resta indipendente.
- Co-op LAN con RAC1 e11d891a, motore a23adaf, impronta 74e5842599aa9a4c. Con il tablet come giocatore 2 in Moderno e Linux in Terza persona, entrambi i log riportano 5.400 frame senza desincronizzazioni. Per verificare il profilo Moderno del tablet usare RAC1_ADVANCED=1 sull'host Linux senza finestra. Restano da misurare attese di rete e interruzioni audio quando la simulazione rallenta.
- Prima della distribuzione su Google Play valutare una variante con aggiornamenti gestiti da Play, verificare il caricamento della libreria compilata localmente e le licenze di distribuzione. L'APK di sviluppo resta destinato ai test.

## Anteprima 5 · 26 dicembre 2026

Il launcher contiene i quattro kit ARM64. Ogni capitolo usa la propria immagine del disco, due cartelle di installazione e una cartella separata per i salvataggi. RAC1 conserva i percorsi esistenti. Per i tre port SDL il launcher espone la scelta fra touchscreen e controller. I filmati prerenderizzati restano esclusi.

| Capitolo | Verifica sul Samsung SM-X820 | Prova ancora necessaria |
| --- | --- | --- |
| RAC1 | Riallineamento a dev e nuova build ARM64. Sul tablet rimane lo slot giocabile dell’anteprima 4. | Aggiornamento dalla ISO privata e nuova partita in co-op dopo il rebase. |
| RAC2 | Generazione e compilazione locale di 393 unità, collegamento ed esportazione dei modelli. Menu iniziale visibile nella prova Vulkan senza finestra di 2.450 frame. | Ripetere l’intero percorso dal selettore ISO, entrare nel primo livello e verificare pad, audio, salvataggio e ripresa. |
| RAC3 | Estrazione del programma principale e di I5BOOTN.ELF, esportazione di 51 mondi e 7.034 classi. Menu iniziale visibile. Il primo livello può bloccarsi o mostrare una schermata nera. | Riprodurre il problema con la superficie SDL, confrontare con Linux e isolare il passaggio grafico che perde l’immagine su Mali. Mantenere l’avviso sperimentale. |
| Deadlocked | Esportazione di 46 livelli. Corretto il ciclo di attesa del filmato. Menu visibile nella prova Vulkan senza finestra di 2.400 frame. | Entrare in partita da SDL, provare anche la modalità cooperativa locale e verificare la persistenza della scheda di memoria. |

Le copie di prova dei tre nuovi capitoli sono state preparate via USB. Per la verifica iniziale di RAC3 e Deadlocked le librerie ARM64 sono state compilate su Linux con il codice generato dai dischi personali. I dati dei dischi e le librerie dei giochi collegate restano fuori dall’APK. L’installer deve rigenerare 132 unità per RAC3 e 102 per Deadlocked. Il confezionamento verifica il collegamento dei tre kit e confronta le impronte dei generatori di RAC3 e Deadlocked con le rispettive build di riferimento.

Il pad SDL passa i test automatici di pressioni, levette, grilletti e rilascio. La croce virtuale segnala lo spostamento laterale in Moderno. Verificare su ciascun capitolo le tre modalità di controllo, la sensibilità, la visuale e il comportamento del pad fisico. Controllare i tocchi sui menu in presenza dell’overlay. Il percorso dedicato alle icone di RAC1 è ancora specifico del primo gioco.

Rete del motore verificata con 37 test Linux e quattro sessioni da 300 tick tra Linux e Android. Entrambi hanno ospitato in lockstep e rollback senza desincronizzazioni. Restano da verificare le singole modalità di gioco, Windows, macOS, relay e riconnessione. Il supporto Wii U dipende dal futuro port.

Prima della beta verificare inoltre l’installazione completa da interfaccia e il recupero da interruzione per ogni disco supportato, la resa delle trasparenze sulle GPU senza dual-source blending e la memoria usata dai generatori. Tenere separate le PR del motore e dei giochi dirette a dev. Nessun tag del motore.

### RAC3 · test di rete e grafica

Con RAC3 2d50ae7 e motore 17e17fa si possono compilare due build diagnostiche con `RAC3_NET=ON`, `RAC3_MOVIES=OFF` e `RAC3_VULKAN=REQUIRED`. Usare lo stesso disco NTSC-U, audio disattivato, `RAC3_HEADLESS=1`, `RAC3_PIPELINE=0`, `RAC3_SINK_THREAD=0`, `RAC3_FRAMES=1550` e `RAC3_NET_AUTO_AT=300`. Impostare `RAC3_NET_AUTO=host:46122` sull’host e `RAC3_NET_AUTO=join:<indirizzo-LAN>:46122` sull’altro dispositivo. Per Android eseguire il test con l’app attiva. Controllare i log di entrambi.

- Senza la correzione per i filmati mancanti, Linux restava nella sequenza iniziale e il tablet si fermava al tick 82.
- Dopo la correzione, in entrambi i versi l’host ha simulato 1.250 frame e il secondo dispositivo 1.249 prima della chiusura dell’host, senza desincronizzazioni. Il numero di attese è ancora alto. Questo test automatico riguarda il programma della storia fino al menu. La build ordinaria mantiene l’opzione sperimentale di dev disattivata.
- Su Linux la sequenza che avvia il livello 1 produce immagini ai frame 2.600, 2.700, 2.800, 2.950 e 3.200 anche con le varianti degli shader mobili e le funzioni mancanti su Mali disattivate. Il controllo Vulkan fino al frame 2.580 su Linux segnala dieci oggetti ancora vivi alla distruzione del dispositivo sia nella configurazione desktop sia nella prova degli shader mobili (`VUID-vkDestroyDevice-device-05137`). Da indagare separatamente. La causa dello schermo nero su Mali resta aperta.

## Anteprima 6 · 27 dicembre 2026

L’APK di sviluppo per ARM64 è stato installato con ADB sul Samsung SM-X820 senza disinstallare l’app. È stata confrontata la firma di debug con la versione installata tramite il normale aggiornamento Android ed è stata verificata l’identità del file tramite SHA-256. Include il motore 327a22a (dev f2bb927), RAC1 a7976975, RAC2 3d4983b, RAC3 2d50ae7 e Deadlocked a7abdeb. Il controllo automatico dei generatori riguarda i pacchetti di RAC3 e Deadlocked. I quattro giochi si aggiornano separatamente dal launcher tramite **Aggiorna**.

### Riscontri sul tablet

Le prove interattive dei tre nuovi capitoli sono state eseguite con l’anteprima 5. Per evitare di lasciare partite di prova si è scelto di continuare senza creare salvataggi. Gli installer sono stati eseguiti con gli strumenti dell’app e le ISO private tramite ADB. Il percorso completo dal selettore documenti per questi giochi resta da ripetere. Le prove senza finestra non misurano il comportamento dell’interfaccia Android.

| Titolo | Prova effettuata | Limite osservato |
| --- | --- | --- |
| Going Commando | Menu, tocco diretto su Nuova partita, sequenza in tempo reale, primo livello, levetta, salto e pausa. | Il primo caricamento può lasciare l’ultima schermata del menu per circa un minuto. Circa 11–12 presentazioni/s nella prima scena giocabile. |
| Up Your Arsenal | Tocco diretto, introduzione e pausa. Con la correzione di Clang sono state compilate sul tablet tutte le 132 unità dopo aver ripreso la generazione già completata (43 operazioni, circa 88 minuti). Confrontati i dati esportati e provato il menu con la libreria locale. | Schermata nera o immagine precedente nel primo livello, riprodotta anche su SDL. Menu di pausa ancora utilizzabile. Enhanced Low e risoluzione 0,5× non risolvono. Ripristinate le impostazioni di partenza. Le modifiche diagnostiche ai comandi Vulkan sono escluse. |
| Deadlocked | Menu, selezione diretta di Single Player, croce, levette, conferma, pausa e ingresso nel tutorial. Ripetuta una build pulita dalla ISO sul tablet dopo il rebase, 19 operazioni di generazione e 102 unità compilate. Dati esportati identici al riferimento e immagini identiche ai frame 1.450 e 2.200. | Circa 6 presentazioni/s nella scena di addestramento a scala automatica 4×. Misurare il profilo a risoluzione originale. |

Le misure sono campioni di SurfaceFlinger durante la generazione di RAC3 in parallelo. Ripeterle senza carichi aggiuntivi, distinguendo il ritmo della simulazione dalle presentazioni. Restano scatti audio e possibili differenze di trasparenza.

### Modifiche e prossime verifiche

- Clang esauriva la memoria su boot.cpp e front2.cpp anche a -O0. Per i file oltre 10 MB di RAC3 e Deadlocked il compilatore evita le ottimizzazioni intermedie. La compilazione di boot.cpp è passata con un picco osservato intorno a 1,1 GB. Verificare su dispositivi con meno RAM.
- Il pad virtuale SDL conserva un tocco breve fino alla lettura successiva e lo annulla alla perdita del focus. Indietro di Android richiede conferma per tornare alla libreria. Verificare le due modifiche dalla nuova interfaccia sul dispositivo.
- Verificati 11 test degli installer, pad SDL su Linux, 37 test di rete e test del motore per i dialoghi senza audio. Launcher desktop con 39 test passati e uno specifico di Windows saltato.
- Priorità successive per la beta sono l’immagine di RAC3 su Mali, i tempi di caricamento e le prestazioni, l’aggiornamento dal launcher dei quattro slot attivi, le prove con controller fisico, il multiplayer per ciascun gioco e le verifiche di distribuzione. Nessuna pubblicazione o modifica a main.

Verificato anche il percorso di aggiornamento di RAC1 con il kit della 6 e la ISO PAL privata della 4. In una cartella temporanea sul tablet sono stati compilati i 22 file e collegato il gioco. I 2.058.000 settori confrontati risultano identici. Completate le conversioni di modelli, livelli e sequenze di volo. Lo slot di gioco attivo resta quello della 4. Le copie attive dei tre capitoli successivi sono quelle compilate sul tablet con i kit della 5.

## Anteprima 7 · 27 dicembre 2026

Build di sviluppo locale. I sei rami port/android includono i rispettivi dev controllati durante la prova. Per il prossimo checkpoint usare `python3 android/dev_snapshot.py --fetch` nel launcher e confrontare i riferimenti prima e dopo la build. Nessun tag né pubblicazione. Base del motore 8a59a8f, launcher 516473c, RAC1 9d4c403f, RAC2 33272ec, RAC3 3b4db69, Deadlocked 132756f. Solo per Android con motore esterno RAC1 usa 0.1.31 come gli altri tre. Rimuovere la differenza quando dev aggiorna il pin.

- Sul Samsung SM-X820 il launcher ha aggiornato RAC1 dalla copia privata PAL. Compilate 22 unità, confrontati 2.058.000 settori e completate le conversioni. Verificati titolo, menu in italiano e apertura delle opzioni toccando la voce.
- I tre titoli SDL usano build ARM64 di prova compilate sul PC e caricate via USB in slot separati sul tablet, con i dati già estratti sul dispositivo. Gli slot precedenti sono rimasti intatti. Non sono state ripetute tre installazioni da zero con il kit della 7.
- RAC3 su Mali-G720 richiede ora robustBufferAccess. Il motore espone una scelta facoltativa, abilitata dal solo RAC3 Android. La prova senza finestra raggiunge il frame 3.200 con i thread normali. Dal launcher si vede Veldin, funzionano movimento, salto, pausa, ripresa e la conferma di uscita tramite Indietro. Due campioni SurfaceFlinger intorno a 22 presentazioni/s in gioco. Restano trasparenze, stalli audio e l'indagine sugli accessi dei singoli shader. Il controllo dei limiti evita il blocco osservato, non identifica l'istruzione responsabile.
- Aggiorna può riutilizzare i file oggetto privati dei giochi SDL dopo una prima compilazione con il nuovo installer. Verificati su Android compilazione e collegamento di un piccolo modulo, più una singola unità per titolo con ISO completa e confronto degli oggetti fra due cartelle di prova. Per RAC3 il campione esclude le traduzioni VU aggiuntive. Servono due aggiornamenti completi per titolo per misurare il risparmio reale.
- Passati 16 test degli installer, test del pad SDL e banco audio. Launcher desktop con 39 test passati e uno specifico Windows saltato. Rete con 47 test su Linux, 14 eseguiti anche su Android. Fra i due sistemi quattro prove da 300 tick con ruoli scambiati in lockstep e rollback, log identici, zero desincronizzazioni. Da ripetere una partita reale con le build attuali prima del checkpoint.
- RAC2 arriva alla prima area giocabile, dopo oltre un minuto con l'ultimo menu visibile durante il primo caricamento. Due campioni a circa 12 e 14 presentazioni/s. Deadlocked raggiunge il tutorial, circa 5–6 presentazioni/s alla scala automatica 4×. Entrambi tornano al launcher dopo la conferma. Nei menu SDL alcune voci richiedono la conferma con la croce virtuale.

### Prima della beta

1. Ripetere le misure di RAC2 e Deadlocked a scala originale e separare tempo CPU, GPU e compilazione degli shader. Verificare su un secondo dispositivo. Coordinare eventuali cambi dei valori predefiniti con le PR per lo schermo.
2. Verificare installazioni pulite, aggiornamenti completi e recupero dopo interruzioni su tutti e quattro i titoli. Misurare spazio e tempo della cache e verificare la compatibilità delle revisioni disco.
3. Provare le partite complete con un controller fisico, LAN e relay contro Linux, Windows e macOS. Controllare riconnessione, cambi livello e salvataggi.
4. Completare il lavoro sui filmati prerenderizzati, le verifiche di licenza, firma e distribuzione. Al checkpoint concordato registrare revisioni e toolchain, fare build pulite, ripetere i test e preparare PR distinte verso dev. Mantenere separato il motore.
