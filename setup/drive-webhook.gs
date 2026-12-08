/**
 * BriefCase: Drive -> Trigger.dev relay.
 *
 * Google Drive can only report changes by calling a web address. This Apps
 * Script, deployed as a web app in the firm's Google account, is that address:
 * when Drive reports a change in the Injury Cases folder, it starts the
 * scan-client-folders task on Trigger.dev straight away.
 *
 * Setup steps: setup/trigger-dev.md, section 7.
 */

var TRIGGER_URL = 'https://api.trigger.dev/api/v1/tasks/scan-client-folders/trigger';

/** Drive POSTs here. Its notifications carry no body, so any valid call means "go look". */
function doPost(e) {
  var props = PropertiesService.getScriptProperties();
  var secret = props.getProperty('WEBHOOK_SECRET');
  if (!secret || !e || !e.parameter || e.parameter.k !== secret) {
    return ContentService.createTextOutput('ignored');
  }
  var res = UrlFetchApp.fetch(TRIGGER_URL, {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + props.getProperty('TRIGGER_SECRET_KEY') },
    payload: JSON.stringify({ payload: { source: 'drive' } }),
    muteHttpExceptions: true,
  });
  if (res.getResponseCode() >= 300) {
    console.error('Trigger.dev refused the scan: ' + res.getResponseCode() + ' ' + res.getContentText());
  }
  return ContentService.createTextOutput('ok');
}

/** Run once from the editor. Makes the secret that goes on the end of the web app URL. */
function setup() {
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('TRIGGER_SECRET_KEY')) {
    throw new Error('Add TRIGGER_SECRET_KEY under Project Settings > Script Properties first.');
  }
  var secret = props.getProperty('WEBHOOK_SECRET');
  if (!secret) {
    secret = Utilities.getUuid().replace(/-/g, '');
    props.setProperty('WEBHOOK_SECRET', secret);
  }
  // Also asks for permission to call Trigger.dev, so doPost can later.
  UrlFetchApp.fetch('https://api.trigger.dev', { muteHttpExceptions: true });
  console.log('Add this to the end of the web app URL: ?k=' + secret);
}
