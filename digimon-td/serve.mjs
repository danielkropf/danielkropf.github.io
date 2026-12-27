// Local preview supports optional sign-in. Automated tests default to offline.
import { createPreviewServer } from './preview-server.mjs';

const host = '127.0.0.1';
const port = Number(process.env.DIGITD_PORT || 8032);
export const server = createPreviewServer({ offline: process.env.DIGITD_OFFLINE === '1' });
server.listen(port, host, () => {
  console.log('DigiTD local · http://' + host + ':' + server.address().port + '/digimon-td/');
});
