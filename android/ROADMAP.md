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
