const { mkdir, writeFile } = require('node:fs/promises');
const path = require('node:path');
const { AndroidConfig, withAndroidManifest, withAppDelegate, withDangerousMod } = require('expo/config-plugins');

const resourceName = 'motorly_data_extraction_rules';
const exclusions = [
  'root', 'file', 'database', 'sharedpref', 'external',
  'device_root', 'device_file', 'device_database', 'device_sharedpref'
].map(domain => `    <exclude domain="${domain}" path="." />`).join('\n');

module.exports = function withDeviceOnlyStorage(config) {
  config = withAndroidManifest(config, mod => {
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    application.$['android:dataExtractionRules'] = `@xml/${resourceName}`;
    return mod;
  });

  config = withDangerousMod(config, ['android', async mod => {
    const directory = path.join(mod.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res', 'xml');
    await mkdir(directory, { recursive: true });
    await writeFile(path.join(directory, `${resourceName}.xml`), `<?xml version="1.0" encoding="utf-8"?>
<data-extraction-rules>
  <cloud-backup>
${exclusions}
  </cloud-backup>
  <device-transfer>
${exclusions}
  </device-transfer>
</data-extraction-rules>
`);
    return mod;
  }]);

  return withAppDelegate(config, mod => {
    const marker = '    // Motorly device-only storage';
    const entry = '    let delegate = ReactNativeDelegate()';
    const source = mod.modResults.contents;
    if (source.includes(marker)) return mod;
    if (mod.modResults.language !== 'swift' || !source.includes(entry)) {
      throw new Error('Could not install the Motorly iOS backup exclusion in AppDelegate.');
    }
    mod.modResults.contents = source.replace(entry, `${marker}
    do {
      var documents = try FileManager.default.url(
        for: .documentDirectory, in: .userDomainMask, appropriateFor: nil, create: true
      )
      var values = URLResourceValues()
      values.isExcludedFromBackup = true
      try documents.setResourceValues(values)
    } catch {
      NSLog("Motorly could not mark its Documents directory for backup exclusion: %@", String(describing: error))
    }

${entry}`);
    return mod;
  });
};
