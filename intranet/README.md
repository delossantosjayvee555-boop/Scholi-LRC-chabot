# SCHOLI campus library

Use one installation per school. This read-only companion runs on a school computer with Node.js 22 or newer. Lessons and diagrams ship with it. The optional tutor uses a separately installed local model. The school network must stay available, even when internet service drops. Online accounts, circulation, live availability, cloud AI and private records stay in the hosted application.

## Try the fictional catalog

From the extracted folder on Linux or macOS, run

    SCHOOL=demo CATALOG=intranet/demo-public.json CAMPUS_ORIGIN=http://127.0.0.1:8787 node intranet/server.mjs

Visit http://127.0.0.1:8787 on that computer. Search Nature, open a photosynthesis lesson and disconnect the internet to confirm both still work. Stop with Ctrl+C. This loopback demo has no login. Keep it on a trusted machine.

## Publish approved records

In the hosted librarian catalog editor, open Offline catalog for public sharing and choose Export public snapshot. Use it only if every title, author, subject, ISBN and call number can be shared permanently. Check the file for private text. Never put private records or passwords in it. Copies cannot be revoked. Maximum 50,000 titles and 16 MB. Store outside the web root. Set SCHOOL to the exact school slug in the file. To update, validate a new export then rename it over the old file on the same filesystem. Visible clients check every minute and on reconnection. A disconnected tab can retain its last copy. Nothing uploads back to the cloud.

## Serve a school network

1. Configure a school-only DNS name and allow inbound HTTPS only from campus devices. Block public access and keep ports 8787 and 11434 on loopback. Use an unprivileged service account with read-only catalog access.
2. Install Caddy 2.8 or later. In a Bash shell substitute the school's own values.

       export SCHOOL=demo CATALOG=/srv/library/demo-public.json
       export CAMPUS_ORIGIN=https://library.school.example
       export CAMPUS_USER=reader
       export CAMPUS_PASSWORD_HASH="$(caddy hash-password)"
       caddy validate --config intranet/Caddyfile --adapter caddyfile

   Enter a unique campus password when prompted. Never reuse owner credentials. The sample gate provides shared read access only. Use school identity controls for individual access. Trust only the verified Caddy public root certificate on managed clients. Protect the private key.
3. Start Node and Caddy in separate service processes with the relevant environment above. Configure startup on reboot.

       node intranet/server.mjs
       caddy run --config intranet/Caddyfile --adapter caddyfile

4. Verify that anonymous access is denied and authenticated access works with the internet disconnected. Check a replacement export and the school name. Remove any demo file from service before rollout.

## Optional tutor

Preinstall Ollama and a school-approved local model while online. Set OLLAMA_NO_CLOUD=1 for the Ollama service and block outbound network access. Keep Ollama on 127.0.0.1:11434. Set LOCAL_MODEL to the installed model tag before starting Node. Test on school hardware with the internet disconnected. One request can run at a time with a 45 second timeout. Keep personal data out of prompts. Review accuracy and suitability before enabling for students. Leave LOCAL_MODEL unset for lessons and catalog only.

## Individual devices without a campus server

While online open https://chat.scholinexus.com/offline.html and choose Download offline guide. Wait for the ready message. Open the same address offline in the same browser profile. Reopen an approved JSON file from the device for each session. Browser storage cleanup may require another download. External links require internet. The device tutor works only with a supported, already installed browser model.
