package it.racnative.launcher;

/** The packaged tools keep their original diagnostics in setup.log. */
final class SetupMessages {
    static String english(String message) {
        return message.replace("Estrazione e verifica dei file del disco","Extracting and verifying disc files")
            .replace("Generazione del codice dalla ISO… (alcuni minuti)","Generating code from the ISO… (a few minutes)")
            .replace("Compilazione ARM64","Compiling for ARM64").replace(" recuperati"," reused")
            .replace("Collegamento del motore","Linking the engine")
            .replace("Controllo dei dati","Checking data").replace("Modelli e texture","Models and textures")
            .replace("Livelli…","Levels…").replace("Sequenze di volo","Flight sequences")
            .replace("Verifica del disco e dei file di compilazione","Verifying disc and build files")
            .replace("Lettura del programma dal disco","Reading the program from the disc")
            .replace("Generazione dei livelli","Generating levels").replace("Traduzione delle unità vettoriali","Translating vector units")
            .replace("Riutilizzo del codice ARM64 verificato","Reusing verified ARM64 code")
            .replace("Esportazione delle texture","Exporting textures")
            .replace("Esportazione di mondi e modelli","Exporting worlds and models")
            .replace("Esportazione di modelli e texture","Exporting models and textures")
            .replace("Attivazione…","Activating…").replace("È richiesta la ISO NTSC-U","Required NTSC-U ISO")
            .replace("Il disco non corrisponde a una versione supportata.","Unsupported disc version.")
            .replace("Eseguibile del disco non valido.","Invalid disc executable.");
    }
}
