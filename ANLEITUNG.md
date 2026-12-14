# Lernwerk – deine eigene Lern-App für iPhone und iPad

Lernwerk ist eine Web-App, die du auf den Home-Bildschirm legst. Danach startet sie wie eine normale App: ohne Browserleiste und auch offline. Du brauchst dafür keinen Mac, kein Xcode und kein Apple-Entwicklerkonto.

## Was die App kann

| Bereich | Funktionen |
|---|---|
| **Start** | Tagesziel-Ring, Lernserie 🔥, XP, fällige Karten, Fächer-Übersicht |
| **Lernzettel** | Text mit Überschriften, **fett**, Listen und ==Markierung==, Fotos aus Kamera oder Mediathek, Fächer, Favoriten, Suche |
| **Karteikarten** | Decks, Lernen mit Wiederholungsplan (Nochmal / Schwer / Gut / Leicht), „Alle durchgehen“, Quiz mit vier Antworten |
| **KI** (Claude) | Tutor-Chat mit Foto-Aufgaben, Karteikarten aus einem Lernzettel, Quiz aus einem Lernzettel |
| **Mehr** | Profil (Klasse, Schulform), Tagesziel, Fächer verwalten, API-Schlüssel, Modellwahl, Sicherung exportieren und importieren |

Alle Daten liegen nur auf dem Gerät (IndexedDB). Nur Anfragen an die KI gehen ins Internet, und zwar direkt zu Anthropic.

## 1. App ins Internet stellen (einmalig)

iOS installiert eine Web-App nur von einer **https**-Adresse. Lad dafür den Ordner `Lernwerk` (ohne den Unterordner `tools`) bei einem kostenlosen Hoster hoch.

**Netlify Drop (am einfachsten):**
1. Am PC <https://app.netlify.com/drop> öffnen und ein kostenloses Konto anlegen.
2. Den Ordner `Lernwerk` in das Fenster ziehen.
3. Du bekommst eine Adresse wie `https://irgendwas.netlify.app`. Im Netlify-Menü kannst du den Namen ändern.

**Alternative:** GitHub Pages (kostenloses GitHub-Konto, öffentliches Repository).

Die Adresse ist zwar öffentlich, aber niemand sieht deine Lernzettel. Jedes Gerät hat seine eigenen Daten.

## 2. Auf iPhone und iPad installieren

1. Die Adresse in **Safari** öffnen.
2. Auf **Teilen** tippen (Quadrat mit Pfeil) und dann **„Zum Home-Bildschirm“** wählen.
3. Lernwerk vom Home-Bildschirm aus starten.

Auf dem iPad genauso. Dort erscheint links eine Seitenleiste.

## 3. KI einrichten

1. Auf <https://console.anthropic.com> ein Konto anlegen, Guthaben aufladen und unter **API Keys** einen Schlüssel erstellen.
2. In Lernwerk unter **Mehr → KI-Einstellungen** den Schlüssel eintragen und auf **Verbindung prüfen** tippen.
3. Modell wählen:
   - **Claude Opus 5.5**: beste Erklärungen (Voreinstellung)
   - **Claude Sonnet 5.5**: schneller und günstiger
   - **Claude Haiku 5.5**: am günstigsten

Der Schlüssel bleibt auf dem Gerät und kommt nicht in die Sicherung. Er wird nur an Anthropic geschickt. Auf dem iPad trägst du ihn noch einmal ein.

## Daten zwischen iPhone und iPad übertragen

Es gibt keine automatische Synchronisierung. So geht es von Hand:

1. **Mehr → Sicherung erstellen** und die Datei per AirDrop ans iPad schicken (oder in „Dateien“ sichern).
2. Auf dem iPad: **Mehr → Sicherung importieren** und die Datei wählen.

Gleiche Einträge werden überschrieben, alles andere bleibt erhalten. Mach ab und zu eine Sicherung, denn iOS kann Daten von Web-Apps löschen, die wochenlang nicht geöffnet wurden.

## Die App ändern

- Nach einer Änderung in `sw.js` die Zeile `const VERSION = "lernwerk-v1"` hochzählen (v2, v3 …) und den Ordner neu hochladen. Die Geräte holen sich die neue Fassung beim nächsten Start mit Internet.
- KI-Bibliothek aktualisieren: im Ordner `tools` erst `npm install` und dann `npm run vendor` ausführen.
- Icons neu erzeugen: `python tools/make_icons.py`
- Am PC testen: im Ordner `Lernwerk` den Befehl `python -m http.server 5173` ausführen und <http://localhost:5173> öffnen.

## Aufbau

```
index.html            Einstieg
manifest.webmanifest  App-Name, Icons, Vollbild
sw.js                 Offline-Modus
css/app.css           Design (hell/dunkel, iPhone/iPad)
js/app.js             Bildschirme und Abläufe
js/db.js              lokale Datenbank, Sicherung
js/srs.js             Wiederholungsplan für Karteikarten
js/ai.js              Claude-Anbindung (offizielle Anthropic-SDK)
js/md.js              Textformatierung
vendor/anthropic.mjs  gebündelte Anthropic-SDK
```
