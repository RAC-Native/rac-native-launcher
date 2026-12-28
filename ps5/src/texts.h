#pragma once
// ps5/src/texts.h: the launcher's texts in the desktop launcher's five languages. {0} is replaced by the value given.
#include <cstddef>
#include <string>

namespace launcher {

inline constexpr const char* kLanguages[] = {"it", "en", "fr", "es", "de"};
inline constexpr const char* kLanguageNames[] = {"Italiano", "English", "Français", "Español", "Deutsch"};
inline constexpr int kLanguageCount = 5;

enum class T {
    kPlay, kSettings, kCard, kPrefs, kQuit, kBack, kChange, kGame, kPage, kReset, kOk, kCancel,
    kReady, kPlanned, kAbsent, kNoDisc, kHalfDisc, kOtherDisc,
    kPlannedText, kAbsentText, kNoDiscText, kHalfDiscText, kOtherDiscText,
    kLast, kPlayed, kHoursMinutes, kMinutes, kStory,
    kLog, kNoLog, kNoSettings, kNoSettingsText,
    kBackupNow, kBackupNowText, kBackups, kNoCard, kNoBackups, kRestore, kDelete, kRestoreAsk, kDeleteAsk, kBackedUp, kRestored, kDeleted, kFailed,
    kManual, kBeforeRestore, kFiles,
    kLanguage, kLanguageText, kScan, kScanText, kScanned, kFolder, kFolderText, kVersion,
    kQuitAsk, kStarting, kStartFailed, kCrashed, kCrashedText, kSeeLog, kClose, kResetDone, kScroll, kReturn, kEffects, kEffectsText, kAmbience, kAmbienceText, kIntro, kIntroText, kOn, kOff,
    kCount
};

inline constexpr const char* kTexts[static_cast<std::size_t>(T::kCount)][kLanguageCount] = {
    /* kPlay */ {"Gioca", "Play", "Jouer", "Jugar", "Spielen"},
    /* kSettings */ {"Impostazioni", "Settings", "Paramètres", "Ajustes", "Einstellungen"},
    /* kCard */ {"Memory card", "Memory card", "Carte mémoire", "Tarjeta de memoria", "Memory Card"},
    /* kPrefs */ {"Launcher", "Launcher", "Launcher", "Launcher", "Launcher"},
    /* kQuit */ {"Esci", "Quit", "Quitter", "Salir", "Beenden"},
    /* kBack */ {"Indietro", "Back", "Retour", "Atrás", "Zurück"},
    /* kChange */ {"Cambia", "Change", "Modifier", "Cambiar", "Ändern"},
    /* kGame */ {"Cambia gioco", "Change game", "Changer de jeu", "Cambiar de juego", "Spiel wechseln"},
    /* kPage */ {"Pagina", "Page", "Page", "Página", "Seite"},
    /* kReset */ {"Predefiniti", "Defaults", "Par défaut", "Predeterminados", "Standard"},
    /* kOk */ {"Conferma", "Confirm", "Confirmer", "Confirmar", "Bestätigen"},
    /* kCancel */ {"Annulla", "Cancel", "Annuler", "Cancelar", "Abbrechen"},
    /* kReady */ {"Pronto", "Ready", "Prêt", "Listo", "Bereit"},
    /* kPlanned */ {"In arrivo", "Coming later", "À venir", "Próximamente", "Kommt später"},
    /* kAbsent */ {"Non ancora su PS5", "Not on the PS5 yet", "Pas encore sur PS5", "Aún no está en PS5", "Noch nicht auf der PS5"},
    /* kNoDisc */ {"Manca l'immagine del disco", "No disc image", "Image du disque absente", "Falta la imagen del disco", "Kein Disc-Image"},
    /* kHalfDisc */ {"Immagine del disco incompleta", "The disc image is not whole", "Image du disque incomplète", "Imagen del disco incompleta", "Disc-Image unvollständig"},
    /* kOtherDisc */ {"Versione del disco non supportata", "This version of the disc is not supported", "Version du disque non prise en charge", "Versión del disco no compatible", "Disc-Version nicht unterstützt"},
    /* kPlannedText */ {"Questo port è ancora in lavorazione. Comparirà qui quando sarà pronto.", "This port is still being made. It will be here when it is ready.", "Ce portage est encore en cours. Il apparaîtra ici une fois prêt.", "Este port aún está en desarrollo. Aparecerá aquí cuando esté listo.", "Dieser Port ist noch in Arbeit. Er erscheint hier, sobald er fertig ist."},
    /* kAbsentText */ {"Il gioco non è ancora in questa app. Quando la sua versione PS5 sarà pronta, copiala nella cartella games.", "The game is not in this app yet. When its PS5 version is ready, copy it into the games folder.", "Le jeu n'est pas encore dans cette app. Quand sa version PS5 sera prête, copiez-la dans le dossier games.", "El juego aún no está en esta app. Cuando su versión de PS5 esté lista, cópiala en la carpeta games.", "Das Spiel ist noch nicht in dieser App. Sobald seine PS5-Version fertig ist, kopiere sie in den Ordner games."},
    /* kNoDiscText */ {"Copia via FTP la tua immagine ({0}) nella cartella isos di questa app, con qualsiasi nome. Il launcher la riconosce da solo.", "Copy your own image ({0}) by FTP into this app's isos folder, under any name. The launcher recognises it by itself.", "Copiez par FTP votre image ({0}) dans le dossier isos de cette app, sous n'importe quel nom. Le launcher la reconnaît tout seul.", "Copia por FTP tu imagen ({0}) en la carpeta isos de esta app, con cualquier nombre. El launcher la reconoce solo.", "Kopiere dein eigenes Image ({0}) per FTP in den Ordner isos dieser App, unter beliebigem Namen. Der Launcher erkennt es selbst."},
    /* kHalfDiscText */ {"{0} è più corta del disco: la copia è ancora in corso o si è interrotta.", "{0} is shorter than the disc: its copy is still going on, or it stopped.", "{0} est plus courte que le disque : la copie est en cours ou s'est interrompue.", "{0} es más corta que el disco: la copia sigue en curso o se interrumpió.", "{0} ist kürzer als die Disc: Die Kopie läuft noch oder wurde abgebrochen."},
    /* kOtherDiscText */ {"Hai la versione {0}: questo port ne richiede un'altra.", "You have version {0}: this port needs another one.", "Vous avez la version {0} : ce portage en demande une autre.", "Tienes la versión {0}: este port necesita otra.", "Du hast Version {0}: Dieser Port braucht eine andere."},
    /* kLast */ {"Ultimo pianeta", "Last planet", "Dernière planète", "Último planeta", "Letzter Planet"},
    /* kPlayed */ {"Tempo di gioco", "Time played", "Temps de jeu", "Tiempo de juego", "Spielzeit"},
    /* kHoursMinutes */ {"h", "h", "h", "h", "Std."},
    /* kMinutes */ {"min", "min", "min", "min", "Min."},
    /* kStory */ {"Storia", "Story", "Histoire", "Historia", "Geschichte"},
    /* kLog */ {"Registro", "Log", "Journal", "Registro", "Protokoll"},
    /* kNoLog */ {"Nessun registro: avvia il gioco almeno una volta.", "No log yet: start the game once.", "Pas encore de journal : lancez le jeu une fois.", "Aún no hay registro: inicia el juego una vez.", "Noch kein Protokoll: Starte das Spiel einmal."},
    /* kNoSettings */ {"Nessuna impostazione", "No settings", "Aucun paramètre", "Sin ajustes", "Keine Einstellungen"},
    /* kNoSettingsText */ {"Questo gioco si imposta dal proprio menu.", "This game is set from its own menu.", "Ce jeu se règle depuis son propre menu.", "Este juego se ajusta desde su propio menú.", "Dieses Spiel wird in seinem eigenen Menü eingestellt."},
    /* kBackupNow */ {"Fai un backup ora", "Back up now", "Sauvegarder maintenant", "Hacer copia ahora", "Jetzt sichern"},
    /* kBackupNowText */ {"Copia la memory card di questo gioco. Puoi ripristinarla in qualsiasi momento.", "Copies this game's memory card. You can restore it at any time.", "Copie la carte mémoire de ce jeu. Vous pouvez la restaurer à tout moment.", "Copia la tarjeta de memoria de este juego. Puedes restaurarla cuando quieras.", "Kopiert die Memory Card dieses Spiels. Du kannst sie jederzeit wiederherstellen."},
    /* kBackups */ {"Backup", "Backups", "Sauvegardes", "Copias", "Sicherungen"},
    /* kNoCard */ {"Non c'è ancora una memory card: salva prima una partita.", "There is no memory card yet: save a game first.", "Pas encore de carte mémoire : enregistrez d'abord une partie.", "Aún no hay tarjeta de memoria: guarda antes una partida.", "Noch keine Memory Card: Speichere zuerst ein Spiel."},
    /* kNoBackups */ {"Nessun backup.", "No backups.", "Aucune sauvegarde.", "Sin copias.", "Keine Sicherungen."},
    /* kRestore */ {"Ripristina", "Restore", "Restaurer", "Restaurar", "Wiederherstellen"},
    /* kDelete */ {"Elimina", "Delete", "Supprimer", "Eliminar", "Löschen"},
    /* kRestoreAsk */ {"Ripristinare il backup del {0}? La memory card attuale viene prima salvata in un altro backup.", "Restore the backup of {0}? The memory card of now is backed up first.", "Restaurer la sauvegarde du {0} ? La carte mémoire actuelle est d'abord sauvegardée.", "¿Restaurar la copia del {0}? Antes se guarda una copia de la tarjeta actual.", "Sicherung vom {0} wiederherstellen? Die aktuelle Memory Card wird vorher gesichert."},
    /* kDeleteAsk */ {"Eliminare per sempre il backup del {0}?", "Delete the backup of {0} for good?", "Supprimer définitivement la sauvegarde du {0} ?", "¿Eliminar para siempre la copia del {0}?", "Sicherung vom {0} endgültig löschen?"},
    /* kBackedUp */ {"Backup fatto", "Backup made", "Sauvegarde faite", "Copia hecha", "Sicherung erstellt"},
    /* kRestored */ {"Memory card ripristinata", "Memory card restored", "Carte mémoire restaurée", "Tarjeta restaurada", "Memory Card wiederhergestellt"},
    /* kDeleted */ {"Backup eliminato", "Backup deleted", "Sauvegarde supprimée", "Copia eliminada", "Sicherung gelöscht"},
    /* kFailed */ {"Operazione non riuscita: {0}", "That did not work: {0}", "Échec de l'opération : {0}", "No se pudo hacer: {0}", "Das hat nicht geklappt: {0}"},
    /* kManual */ {"Manuale", "By hand", "Manuelle", "Manual", "Von Hand"},
    /* kBeforeRestore */ {"Prima di un ripristino", "Before a restore", "Avant une restauration", "Antes de restaurar", "Vor einer Wiederherstellung"},
    /* kFiles */ {"file", "files", "fichiers", "archivos", "Dateien"},
    /* kLanguage */ {"Lingua", "Language", "Langue", "Idioma", "Sprache"},
    /* kLanguageText */ {"La lingua del launcher. Quella dei giochi si sceglie nei loro menu.", "The launcher's language. The games' own is in their menus.", "La langue du launcher. Celle des jeux se choisit dans leurs menus.", "El idioma del launcher. El de los juegos se elige en sus menús.", "Die Sprache des Launchers. Die der Spiele wählst du in ihren Menüs."},
    /* kScan */ {"Cerca di nuovo i dischi", "Look for discs again", "Rechercher les disques", "Buscar los discos otra vez", "Discs erneut suchen"},
    /* kScanText */ {"Controlla le immagini copiate da poco nella cartella isos.", "Checks the images copied into the isos folder lately.", "Vérifie les images copiées récemment dans le dossier isos.", "Comprueba las imágenes copiadas hace poco en la carpeta isos.", "Prüft die kürzlich in den Ordner isos kopierten Images."},
    /* kScanned */ {"Immagini trovate: {0}", "Images found: {0}", "Images trouvées : {0}", "Imágenes encontradas: {0}", "Gefundene Images: {0}"},
    /* kFolder */ {"Cartella dei dati", "Data folder", "Dossier des données", "Carpeta de datos", "Datenordner"},
    /* kFolderText */ {"Salvataggi, impostazioni, registri e backup. Via FTP è in /data/homebrew, nella cartella di questa app.", "Saves, settings, logs and backups. By FTP it is in /data/homebrew, in this app's folder.", "Sauvegardes, paramètres, journaux. Par FTP, dans /data/homebrew, dans le dossier de cette app.", "Partidas, ajustes, registros y copias. Por FTP está en /data/homebrew, en la carpeta de esta app.", "Spielstände, Einstellungen, Protokolle und Sicherungen. Per FTP in /data/homebrew, im Ordner dieser App."},
    /* kVersion */ {"Versione", "Version", "Version", "Versión", "Version"},
    /* kQuitAsk */ {"Chiudere il launcher?", "Quit the launcher?", "Quitter le launcher ?", "¿Salir del launcher?", "Launcher beenden?"},
    /* kStarting */ {"Avvio di {0}", "Starting {0}", "Lancement de {0}", "Iniciando {0}", "{0} wird gestartet"},
    /* kStartFailed */ {"La console non ha avviato il gioco ({0}).", "The console did not start the game ({0}).", "La console n'a pas lancé le jeu ({0}).", "La consola no inició el juego ({0}).", "Die Konsole hat das Spiel nicht gestartet ({0})."},
    /* kCrashed */ {"{0} si è chiuso per un errore", "{0} stopped with an error", "{0} s'est arrêté sur une erreur", "{0} se cerró por un error", "{0} wurde durch einen Fehler beendet"},
    /* kCrashedText */ {"Le ultime righe del registro:", "The log's last lines:", "Les dernières lignes du journal :", "Las últimas líneas del registro:", "Die letzten Zeilen des Protokolls:"},
    /* kSeeLog */ {"Apri il registro", "Open the log", "Ouvrir le journal", "Abrir el registro", "Protokoll öffnen"},
    /* kClose */ {"Chiudi", "Close", "Fermer", "Cerrar", "Schließen"},
    /* kResetDone */ {"Valori predefiniti ripristinati", "Defaults restored", "Valeurs par défaut rétablies", "Valores predeterminados restaurados", "Standardwerte wiederhergestellt"},
    /* kScroll */ {"Scorri", "Scroll", "Défiler", "Desplazar", "Scrollen"},
    /* kReturn */ {"Per tornare qui dal gioco: tieni premuti touchpad e OPTIONS", "To come back here from the game: hold the touchpad and OPTIONS", "Pour revenir ici depuis le jeu : maintenez le pavé tactile et OPTIONS", "Para volver aquí desde el juego: mantén pulsados el panel táctil y OPTIONS", "Zurück hierher aus dem Spiel: Touchpad und OPTIONS gedrückt halten"},
    /* kEffects */ {"Volume effetti", "Effects volume", "Volume des effets", "Volumen de efectos", "Effektlautstärke"},
    /* kEffectsText */ {"I suoni di spostamento e di scelta.", "The sounds of moving and choosing.", "Les sons de déplacement et de choix.", "Los sonidos al moverte y al elegir.", "Die Töne beim Bewegen und Auswählen."},
    /* kAmbience */ {"Volume musica", "Music volume", "Volume de la musique", "Volumen de la música", "Musiklautstärke"},
    /* kAmbienceText */ {"La musica della mappa galattica.", "The music of the galactic map.", "La musique de la carte galactique.", "La música del mapa galáctico.", "Die Musik der Galaxiekarte."},
    /* kIntro */ {"Introduzione", "Intro", "Introduction", "Introducción", "Intro"},
    /* kIntroText */ {"L'animazione all'avvio. Un tasto qualsiasi la salta.", "The animation at the start. Any button skips it.", "L'animation du démarrage. N'importe quelle touche la passe.", "La animación al iniciar. Cualquier botón la omite.", "Die Animation beim Start. Jede Taste überspringt sie."},
    /* kOn */ {"Sì", "On", "Oui", "Sí", "An"},
    /* kOff */ {"No", "Off", "Non", "No", "Aus"},
};

// A console's own words for a text (console.h), instead of the table's
struct Words {
    T t;
    const char* in[kLanguageCount];
};

inline std::string text(T t, int language, const std::string& value = {}, const Words* own = nullptr) {
    std::string s = kTexts[static_cast<std::size_t>(t)][language];
    for (; own != nullptr && own->t != T::kCount; ++own)
        if (own->t == t) s = own->in[language];
    if (const std::size_t at = s.find("{0}"); at != std::string::npos) s.replace(at, 3, value);
    return s;
}

}  // namespace launcher
