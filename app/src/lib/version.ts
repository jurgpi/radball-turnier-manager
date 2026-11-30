// Version der laufenden App – beim Bauen von vite.config.ts eingetragen.
declare const __APP_VERSION__: string;
declare const __APP_COMMIT__: string;
declare const __APP_BUILD__: string;

export const VERSION = {
	nummer: __APP_VERSION__,
	/** kurzer Commit; „+“ am Ende = lokal mit nicht eingecheckten Änderungen; leer = unbekannt */
	commit: __APP_COMMIT__,
	/** Build-Zeit (ISO) */
	build: __APP_BUILD__
};

export const versionKurz = (v = VERSION) => `v${v.nummer}${v.commit ? ` · ${v.commit}` : ''}`;
