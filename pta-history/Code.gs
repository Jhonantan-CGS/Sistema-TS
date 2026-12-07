const ORDER_FIELDS = 'id,name,parents,trashed,mimeType,webViewLink,createdTime,headRevisionId,capabilities(canEdit),appProperties';
const PDF_TYPE = 'application/pdf';
const CURRENT_PTA_FOLDER = '1aKAJijb3sfSt4Ym3aVfbOFUmGV4GGKCj';
const LEGACY_PTA_FOLDER = '1gxFrsqlASdFENKWhxgmO6bbD5PLblBqY';

// pdf-lib uses this callback while yielding during parsing.
const setTimeout = (callback, delay) => {
  if (delay > 0) Utilities.sleep(delay);
  callback();
};

function doGet() {
  identity_();
  return HtmlService.createHtmlOutputFromFile('History').setTitle('Ordens realizadas')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function identity_() {
  const email = Session.getActiveUser().getEmail().trim().toLowerCase();
  if (!email || !allowedAccounts_().includes(email)) {
    throw new Error('Entre com uma das contas corporativas autorizadas.');
  }
  return email;
}

function allowedAccounts_() {
  const configured = PropertiesService.getScriptProperties().getProperty('PTA_APPROVERS') ||
    (typeof deploymentApprovers === 'string' ? deploymentApprovers : '');
  return configured.toLowerCase().split(',').map(value => value.trim()).filter(Boolean);
}

function folders_() {
  const value = PropertiesService.getScriptProperties().getProperty('PTA_FOLDER_IDS') ||
    [CURRENT_PTA_FOLDER, LEGACY_PTA_FOLDER].join(',');
  const ids = Array.from(new Set(value.split(',').map(id => id.trim())
    .map(id => id === '1aKAJijb3sfSt4Ym3aVfbOFUmGV4KCj' ? CURRENT_PTA_FOLDER : id)
    .filter(id => /^[\w-]+$/.test(id))));
  if (!ids.length) throw new Error('As pastas de PTA precisam ser configuradas.');
  return ids;
}

function listOrders() {
  identity_();
  const files = new Map();
  let unavailable = 0;
  const folders = folders_();
  for (const folder of folders) {
    try {
      for (const file of listFolderOrders_(folder)) files.set(file.id, file);
    } catch (error) {
      unavailable++;
      console.warn('Falha na consulta de pasta PTA', String(error));
    }
  }
  const orders = Array.from(files.values()).sort((a,b) => b.createdTime.localeCompare(a.createdTime)).map(file => ({
    id:file.id, name:file.name, date:file.createdTime, url:file.webViewLink,
    revision:file.headRevisionId, editable:file.capabilities && file.capabilities.canEdit === true
  }));
  return {orders, unavailable, available:folders.length - unavailable};
}

function listFolderOrders_(folder) {
  const folderFiles = [];
  const parent = Drive.Files.get(folder, {supportsAllDrives:true, fields:'driveId'});
  let pageToken;
  do {
    const options = {
      q: "'" + folder + "' in parents and trashed = false and mimeType = 'application/pdf' and name contains 'PTA_'",
      fields:'nextPageToken,files(' + ORDER_FIELDS + ')', pageToken,
      supportsAllDrives:true, includeItemsFromAllDrives:true
    };
    if (parent.driveId) Object.assign(options, {corpora:'drive', driveId:parent.driveId});
    const page = Drive.Files.list(options);
    for (const file of page.files || []) {
      if (/^PTA_/i.test(file.name)) folderFiles.push(file);
    }
    pageToken = page.nextPageToken;
  } while (pageToken);
  return folderFiles;
}

async function addComplement(request) {
  const email = identity_();
  const {id, revision, operation, type, description, date, until, photos} = request;
  if (!/^[\w-]+$/.test(id) || !/^[a-f0-9-]{36}$/.test(operation) ||
      !['Observação','Foto','Trabalho','Equipamento'].includes(type) ||
      typeof description !== 'string' || !description.trim() || description.length > 4000 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Array.isArray(photos) || photos.length > 4 ||
      photos.some(photo => typeof photo !== 'string' || photo.length > 700000 || !/^[\w+/=]+$/.test(photo))) {
    throw new Error('Confira os dados do complemento e o tamanho das fotos.');
  }
  const approval = ['Trabalho','Equipamento'].includes(type);
  const approvers = allowedAccounts_();
  const validUntil = String(until || '');
  const allowedFolders = folders_();
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const file = Drive.Files.get(id, {supportsAllDrives:true, fields:ORDER_FIELDS});
    if (file.trashed || file.mimeType !== PDF_TYPE || !/^PTA_/i.test(file.name) ||
        !(file.parents || []).some(parent => allowedFolders.includes(parent)) || !file.capabilities.canEdit) {
      throw new Error('Sem permissão para editar esta ordem.');
    }
    const key = 'pta_' + operation;
    if (file.appProperties && file.appProperties[key]) return {url:file.webViewLink};
    if (approval && (!approvers.includes(email) || request.approve !== true ||
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(validUntil) || validUntil.slice(0,10) !== date ||
        validUntil <= Utilities.formatDate(new Date(), 'America/Sao_Paulo', "yyyy-MM-dd'T'HH:mm"))) {
      throw new Error('A aprovação exige um responsável habilitado e uma validade futura no dia informado.');
    }
    if (!revision || file.headRevisionId !== revision) throw new Error('A ordem mudou. Atualize o histórico e retome o complemento.');
    const bytes = DriveApp.getFileById(id).getBlob().getBytes();
    const pdf = await PDFLib.PDFDocument.load(Uint8Array.from(bytes), {updateMetadata:false});
    const signed = pdf.getForm().getFields().some(field => field instanceof PDFLib.PDFSignature);
    if (signed) throw new Error('Este PDF contém assinatura criptográfica e exige tratamento próprio.');
    const font = await pdf.embedFont(PDFLib.StandardFonts.Helvetica);
    const time = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'dd/MM/yyyy HH:mm:ss');
    const heading = 'Complemento PTA - ' + type;
    const body = [heading, 'Referência: ' + operation, 'Data do trabalho: ' + date,
      (approval ? 'Aprovado por ' : 'Registrado por ') + email + ' em ' + time,
      ...(approval ? ['Validade do complemento: ' + validUntil.replace('T',' ') + ' (Brasília)'] : []),
      '', description].join('\n').replace(/[^\x20-\x7E\xA0-\xFF\n]/gu, '?');
    let page = pdf.addPage();
    let y = page.getHeight() - 54;
    for (const line of body.split('\n')) {
      let remaining = line;
      do {
        if (y < 54) { page = pdf.addPage(); y = page.getHeight() - 54; }
        let length = Math.min(remaining.length, 100);
        while (font.widthOfTextAtSize(remaining.slice(0,length), 11) > page.getWidth() - 92) length--;
        page.drawText(remaining.slice(0,length), {x:46,y,size:11,font});
        remaining = remaining.slice(length);
        y -= 16;
      } while (remaining);
    }
    for (const [index, photo] of photos.entries()) {
      const image = await pdf.embedJpg(Uint8Array.from(Utilities.base64Decode(photo)));
      page = pdf.addPage();
      const size = image.scaleToFit(page.getWidth()-92, page.getHeight()-130);
      page.drawText('Foto ' + (index+1) + ' - ' + heading, {x:46,y:page.getHeight()-54,size:11,font});
      page.drawImage(image, {x:46,y:page.getHeight()-80-size.height,...size});
    }
    const result = await pdf.save({objectsPerTick: Number.POSITIVE_INFINITY});
    const latest = Drive.Files.get(id, {supportsAllDrives:true, fields:'headRevisionId'});
    if (latest.headRevisionId !== revision) throw new Error('A ordem mudou. Atualize o histórico.');
    Drive.Revisions.update({keepForever:true}, id, revision);
    const updated = Drive.Files.update({appProperties:{[key]:'1'}}, id,
      Utilities.newBlob(Array.from(new Int8Array(result.buffer)), PDF_TYPE, file.name),
      {supportsAllDrives:true, fields:'webViewLink,appProperties'});
    if (!updated.appProperties || !updated.appProperties[key]) throw new Error('Confirme o resultado atualizando o histórico.');
    return {url:updated.webViewLink};
  } finally {
    lock.releaseLock();
  }
}
