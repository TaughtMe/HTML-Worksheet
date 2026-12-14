export async function preferences(page) {
  if (await page.locator('.reading').count()) {
    await page.getByRole('button', { name: 'Blatt schließen', exact: true }).focus();
    await page.keyboard.press('Control+,');
  } else if (await page.locator('.main>.toolbar[hidden]').count()) {
    await page.keyboard.press('Control+,');
  } else await page.getByRole('button', { name: 'Einstellungen', exact: true }).click();
  await page.locator('dialog.settings[open]').waitFor();
}
export async function addBook(page, title) {
  await page.getByRole('button', { name: 'Arbeitsheft hinzufügen', exact: true }).click();
  await page.getByLabel('Heftname').fill(title);
  await page.getByRole('button', { name: 'Heft anlegen', exact: true }).click();
}
export async function downloadReport(page) {
  await page.getByRole('button', { name: 'Teilen', exact: true }).click();
  const d = page.locator('dialog.panel[open]');
  await d.getByLabel('Name oder Kennung').fill('Test');
  await d.getByLabel('Dateiformat').selectOption('report');
  await d.getByText('Datei vorbereiten').click();
  await d.getByText('Herunterladen', { exact: true }).click();
  await d.getByRole('button', { name: 'Schließen', exact: true }).click();
}
