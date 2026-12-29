#pragma once
// ps5/src/console.h: what differs from a console to the other: its name, where the games and their files are, its pad, its own words.
#include "texts.h"

#include <string>

namespace launcher {

struct Console {
    const char* name;
    // The folders, under the host's root; {id}: the game's (rac1), {project}: its port's (rac1-native)
    const char *own, *backups, *program, *data, *progress, *settings;
    const char* installed;  // the file that says a game's data are there (null: a disc image is looked for, and read by the game)
    const char* games;      // the ports there are, for one that is not installed (null: not known)
    bool nintendo;          // the pad's buttons: A, B, X, Y, L, R, + (their places change too: the right one confirms)
    bool log;               // the games keep a log on the disk
    bool (*setting)(const std::string& file, const std::string& key);  // among those of any console, the ones that do something
    const Words* words;     // its own texts, ended by one of T::kCount
};

inline constexpr Console kPs5 = {"PS5", "/data/launcher", "/data/backups", "/games/{id}/{id}.bin", "/data/{id}", "/progress.json", "/", nullptr, nullptr, false, true,
                                 [](const std::string&, const std::string&) { return true; }, nullptr};

inline constexpr Words kWiiUWords[] = {
    {T::kAbsent, {"Non ancora su Wii U", "Not on the Wii U yet", "Pas encore sur Wii U", "Aún no está en Wii U", "Noch nicht auf der Wii U"}},
    {T::kAbsentText, {"La versione Wii U di questo gioco non c'è ancora. Comparirà qui quando sarà pronta.", "There is no Wii U version of this game yet. It will be here when it is ready.", "Il n'y a pas encore de version Wii U de ce jeu. Elle apparaîtra ici une fois prête.", "Todavía no hay versión de Wii U de este juego. Aparecerá aquí cuando esté lista.", "Von diesem Spiel gibt es noch keine Wii-U-Version. Es erscheint hier, sobald sie fertig ist."}},
    {T::kNoDisc, {"Non è sulla scheda SD", "Not on the SD card", "Absent de la carte SD", "No está en la tarjeta SD", "Nicht auf der SD-Karte"}},
    {T::kNoDiscText, {"Metti la scheda SD nel PC e apri RAC Native Launcher: in questo gioco, la pagina Wii U prepara la scheda dal tuo disco.", "Put the SD card in the PC and open RAC Native Launcher: this game's Wii U page prepares the card from your own disc.", "Mettez la carte SD dans le PC et ouvrez RAC Native Launcher : la page Wii U de ce jeu prépare la carte à partir de votre disque.", "Pon la tarjeta SD en el PC y abre RAC Native Launcher: la página Wii U de este juego prepara la tarjeta con tu disco.", "Stecke die SD-Karte in den PC und öffne RAC Native Launcher: Die Wii-U-Seite dieses Spiels bereitet die Karte mit deiner Disc vor."}},
    {T::kScan, {"Controlla di nuovo la scheda SD", "Check the SD card again", "Revérifier la carte SD", "Comprobar otra vez la tarjeta SD", "SD-Karte erneut prüfen"}},
    {T::kScanText, {"Cerca i giochi presenti sulla scheda SD.", "Looks for the games on the SD card.", "Recherche les jeux présents sur la carte SD.", "Busca los juegos de la tarjeta SD.", "Sucht die Spiele auf der SD-Karte."}},
    {T::kScanned, {"Giochi sulla scheda: {0}", "Games on the card: {0}", "Jeux sur la carte : {0}", "Juegos en la tarjeta: {0}", "Spiele auf der Karte: {0}"}},
    {T::kFolderText, {"Backup e scelte del launcher, sulla scheda SD. Salvataggi e impostazioni di un gioco stanno nella sua cartella.", "The backups and the launcher's choices, on the SD card. A game's saves and settings are in its own folder.", "Les sauvegardes et les choix du launcher, sur la carte SD. Les parties et les paramètres d'un jeu sont dans son dossier.", "Las copias y las opciones del launcher, en la tarjeta SD. Las partidas y los ajustes de un juego están en su carpeta.", "Die Sicherungen und die Einstellungen des Launchers, auf der SD-Karte. Spielstände und Einstellungen eines Spiels liegen in seinem Ordner."}},
    {T::kReturn, {"Per chiudere il gioco tieni premuto − per un secondo: si torna al menu della Wii U", "To leave the game, hold − for a second: it goes back to the Wii U Menu", "Pour quitter le jeu, maintenez − une seconde : on revient au menu Wii U", "Para salir del juego, mantén pulsado − un segundo: se vuelve al menú de Wii U", "Zum Beenden des Spiels − eine Sekunde halten: Es geht zurück ins Wii-U-Menü"}},
    {T::kCount, {}},
};
// (the options file the game's own code reads; the picture's settings are the PC renderer's, and the port has no vibration)
inline constexpr Console kWiiU = {"Wii U", "/rac-native", "/rac-native/backups", "/wiiu/apps/{project}/{project}.rpx", "/{project}", "/data/progress.json", "/config/", "/assets/disc/layout.txt", "rac1", true, false,
                                  [](const std::string& file, const std::string& key) { return file == "advanced_options.txt" && key != "vibration"; }, kWiiUWords};

}  // namespace launcher
