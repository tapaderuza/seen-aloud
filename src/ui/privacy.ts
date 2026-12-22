import type { AppMode } from '../ai/engine';
import { otherHosts, type PrivacyLedger } from '../edu/ledger';
import { h } from './dom';
import { t } from './i18n';

export const modeName = (m: AppMode): string => ({ private: t('Privado', 'Private'), hybrid: t('Híbrido', 'Hybrid'), cloud: t('Nube', 'Cloud') })[m];

export const modeHelp = (m: AppMode): string =>
  ({
    private: t('Todo se analiza en este ordenador. Ni el vídeo, ni las imágenes, ni el texto salen de él, y Firebase no llega a cargarse.', 'Everything is analysed on this computer. The video, the pictures and the text do not leave it, and Firebase is never loaded.'),
    hybrid: t('Se analiza aquí. Si Gemini Nano no puede describir una imagen, se te pregunta antes de enviarla a la nube.', 'It is analysed here. If Gemini Nano cannot describe a picture, you are asked before it is sent to the cloud.'),
    cloud: t('Una imagen por escena y las instrucciones van a Gemini, de Google. El sonido, los subtítulos y el vídeo entero no se envían.', 'One picture per scene and the instructions go to Gemini, by Google. The sound, the captions and the whole video are not sent.'),
  })[m];

/** What happened to the content, from the counters of the code that did the work. */
export function privacyReport(ledger: PrivacyLedger, mode: AppMode, live: boolean): HTMLElement {
  const row = (name: string, value: string | number) => h('div', {}, h('dt', {}, name), h('dd', {}, String(value)));
  const hosts = live ? otherHosts(performance.getEntriesByType('resource'), location.origin) : null;
  const sent = ledger.framesSent;
  const failures = ledger.notes.filter((n) => n !== 'nano-gone' && n !== 'cloud-declined').length;
  return h(
    'div',
    { className: 'privacy' },
    h(
      'p',
      { className: 'verdict' },
      sent === 0
        ? t('Ninguna imagen, sonido ni texto de este vídeo salió del ordenador.', 'No picture, sound or text of this video left the computer.')
        : t(`${sent} ${sent === 1 ? 'imagen salió' : 'imágenes salieron'} hacia Gemini en la nube, con las instrucciones. El sonido y los subtítulos no.`, `${sent} ${sent === 1 ? 'picture' : 'pictures'} left for Gemini in the cloud, with the instructions. The sound and the captions did not.`),
    ),
    h(
      'dl',
      {},
      row(t('Modo elegido', 'Mode chosen'), modeName(mode)),
      row(t('Imágenes leídas en este ordenador', 'Pictures read on this computer'), ledger.framesRead),
      ledger.framesNano ? row(t('Imágenes descritas por Gemini Nano, en este ordenador', 'Pictures described by Gemini Nano, on this computer'), ledger.framesNano) : null,
      row(t('Imágenes enviadas a la nube', 'Pictures sent to the cloud'), sent),
      row(t('Peticiones a un modelo en la nube', 'Requests to a cloud model'), ledger.remoteRequests),
      row(
        t('Permisos dados para enviar imágenes', 'Permissions given to send pictures'),
        ledger.consents.length ? ledger.consents.map((c) => (c.granted ? t('sí', 'yes') : t('no', 'no'))).join(', ') : mode === 'cloud' ? t('al elegir el modo Nube', 'by choosing Cloud mode') : t('ninguno', 'none'),
      ),
      hosts ? row(t('Otros servidores contactados por esta página', 'Other servers this page has contacted'), hosts.length ? hosts.join(', ') : t('ninguno', 'none')) : null,
    ),
    ledger.notes.includes('nano-gone') ? h('p', {}, t('Gemini Nano dejó de estar disponible. El análisis siguió solo con la lectura local.', 'Gemini Nano stopped being available. The analysis went on with local reading only.')) : null,
    failures ? h('p', {}, t(`El modelo generativo falló en ${failures} de ${ledger.framesRead} imágenes. En ellas solo se usó la lectura local.`, `The generative model failed on ${failures} of ${ledger.framesRead} pictures. Only local reading was used for them.`)) : null,
    ledger.notes.includes('cloud-declined') ? h('p', {}, t('No diste permiso para enviar imágenes. El análisis siguió solo con la lectura local.', 'You did not allow pictures to be sent. The analysis went on with local reading only.')) : null,
    h(
      'details',
      {},
      h('summary', {}, t('Qué garantiza esto y qué no', 'What this does and does not guarantee')),
      h(
        'ul',
        {},
        h('li', {}, t('Procesar en local no significa no usar Internet: la página, el lector de texto y la voz se descargan de este mismo sitio la primera vez.', 'Local processing does not mean no Internet: the page, the text reader and the voice are downloaded from this same site the first time.')),
        h('li', {}, t('La lista de servidores la da el navegador. No incluye lo que hagan sus extensiones ni sus servicios propios.', 'The list of servers comes from the browser. It does not include what its extensions or its own services do.')),
        h('li', {}, t('La voz incluida habla dentro de la página. Las voces del sistema solo se ofrecen si están instaladas en el ordenador.', 'The included voice speaks inside the page. System voices are only offered when they are installed on the computer.')),
        h('li', {}, t('Nada se guarda por su cuenta. Si cierras la página sin descargar el proyecto, el trabajo se pierde.', 'Nothing is saved by itself. If you close the page without downloading the project, the work is lost.')),
      ),
    ),
  );
}
