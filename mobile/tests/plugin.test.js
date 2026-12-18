const assert = require('node:assert/strict');
const { describe, it } = require('node:test');

const withClashWatcher = require('../plugins/withClashWatcher');

describe('withClashWatcher Expo config plugin', () => {
  it('registers and executes manifest and MainApplication mods cleanly', async () => {
    const config = /** @type {any} */ (
      withClashWatcher(
        /** @type {any} */ ({
          name: 'Clash-In',
          slug: 'clash-in',
        }),
      )
    );

    assert.ok(config.mods && config.mods.android);
    assert.equal(typeof config.mods.android.manifest, 'function');
    assert.equal(typeof config.mods.android.mainApplication, 'function');
    assert.equal(typeof config.mods.android.dangerous, 'function');

    const manifestOut = await config.mods.android.manifest({
      modRequest: {},
      modResults: {
        manifest: {
          $: { 'xmlns:android': 'http://schemas.android.com/apk/res/android' },
          application: [{}],
        },
      },
    });

    const manifest = manifestOut.modResults.manifest;
    assert.equal(manifest.$['xmlns:tools'], 'http://schemas.android.com/tools');
    const perms = manifest['uses-permission'].map((p) => p.$['android:name']);
    assert.ok(perms.includes('android.permission.PACKAGE_USAGE_STATS'));
    assert.ok(perms.includes('android.permission.FOREGROUND_SERVICE_DATA_SYNC'));

    const app = manifest.application[0];
    assert.equal(app.service[0].$['android:name'], 'com.clashlinkedin.watcher.ClashWatcherService');
    assert.equal(app.activity[0].$['android:name'], 'com.clashlinkedin.watcher.SyncTrampolineActivity');
    assert.equal(app.receiver[0].$['android:name'], 'com.clashlinkedin.watcher.BootCompletedReceiver');

    const mainAppOut = await config.mods.android.mainApplication({
      modRequest: {},
      modResults: {
        language: 'kt',
        contents: [
          'package com.clashin.app',
          '',
          'class MainApplication : Application() {',
          '  override fun getPackages(): List<ReactPackage> =',
          '    PackageList(this).packages.apply {',
          '    }',
          '}',
        ].join('\n'),
      },
    });

    assert.match(mainAppOut.modResults.contents, /import com\.clashlinkedin\.watcher\.ClashWatcherPackage/);
    assert.match(mainAppOut.modResults.contents, /add\(ClashWatcherPackage\(\)\)/);
  });
});
