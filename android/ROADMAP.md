# Android • piano di lavoro

Le modifiche restano su port/android in ciascun repository, da riallineare spesso a origin/dev. PR distinte verso dev, prima il motore, poi i giochi. Nessun tag del motore. Mantenere il pin dei giochi fino a una release condivisa. Per i test usare RAC_ENGINE_DIR. Coordinare le modifiche a Display e alla scelta del renderer con il lavoro già in corso.

1. **Launcher**. Riutilizzare catalogo, pianeti e font del launcher. Selezione ISO con il selettore di sistema, verifica del disco e dello spazio, avanzamento ed errori leggibili. Verificare tasti direzionali, conferma, indietro, levetta e touch. Cartelle private separate dalla vecchia installazione.
2. **Build locale**. Fornire strumenti ARM64 e codice del port senza dati di gioco. Sul tablet estrarre e verificare il disco, eseguire i generatori di RAC1, compilare la parte dipendente dalla ISO, collegare al motore e preparare i dati. Installazione in staging, attivazione solo a successo. Riprovare dopo interruzione, preservare salvataggi e versione precedente. Aggiornamenti da pacchetti firmati, in futuro prodotti da main dopo il merge e la verifica delle versioni.
3. **RAC1**. Trasferire il supporto Android della 0.8.3 al motore condiviso e alle API di dev. Verificare Vulkan su Mali, sospensione e ripresa, audio, font, impostazioni, salvataggi e ritorno al launcher. Tenere attivo il multiplayer.
4. **Input**. Affiancare Touchscreen a tastiera e controller. Due stick, croce, quattro pulsanti, dorsali, grilletti, L3/R3, Start e Select. Verificare pressioni simultanee e rilascio alla perdita del focus.
5. **Rete**. Confrontare versione del protocollo, impronte, seriali e stato di gioco. Provare host e join LAN e relay, cambio pianeta e riconnessione su Linux, Windows e macOS. Wii U in seguito. Una compilazione con rete abilitata non dimostra l'interoperabilità.
6. **Altri capitoli**. Riutilizzare launcher, supporto di piattaforma e input in RAC2, RAC3 e Deadlocked, uno alla volta. Abilitare installazione per ogni titolo dopo prove con il suo setup e i suoi dischi.
7. **Prima della beta**. Build pulite Android e desktop, regressioni dei test del motore e del launcher, installazione da zero senza PC, aggiornamento interrotto e ripristino, verifica licenze degli strumenti, firma e distribuzione. Nessuna pubblicazione automatica.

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
