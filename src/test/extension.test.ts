import * as assert from 'assert';
import * as vscode from 'vscode';

suite('DevStory Extension Tests', () => {
  test('Extension should be present', () => {
    // Find our extension by checking all loaded extensions
    const devstoryExt = vscode.extensions.all.find(
      (ext) => ext.id.includes('devstory') || ext.packageJSON?.name === 'devstory'
    );
    assert.ok(devstoryExt, 'DevStory extension not found');
  });

  test('Extension should activate', async () => {
    const devstoryExt = vscode.extensions.all.find(
      (ext) => ext.id.includes('devstory') || ext.packageJSON?.name === 'devstory'
    );
    if (!devstoryExt) {
      assert.fail('DevStory extension not found');
    }
    await devstoryExt.activate();
    assert.ok(devstoryExt.isActive, 'Extension failed to activate');
  });

  test('DevStory commands should be registered', async () => {
    const commands = await vscode.commands.getCommands(true);
    const devstoryCommands = commands.filter((c) => c.startsWith('devstory.'));
    assert.ok(devstoryCommands.length > 0, 'No DevStory commands found');

    const expected = [
      'devstory.showTimeline',
      'devstory.startSession',
      'devstory.endSession',
      'devstory.showStats',
      'devstory.clearData',
    ];

    for (const cmd of expected) {
      assert.ok(
        devstoryCommands.includes(cmd),
        `Expected command '${cmd}' not found. Found: ${devstoryCommands.join(', ')}`
      );
    }
  });
});
