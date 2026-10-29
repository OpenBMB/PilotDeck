import fs from 'node:fs';
import path from 'node:path';
import {GatewayUserDialogChannel} from '../../src/gateway/user-dialog/GatewayUserDialogChannel.ts';
import {GatewayUserDialogBus} from '../../src/gateway/user-dialog/GatewayUserDialogBus.ts';
import {GatewayUserDialogJournal} from '../../src/gateway/user-dialog/GatewayUserDialogJournal.ts';
import {FileGatewayUserDialogStore} from '../../src/gateway/user-dialog/FileGatewayUserDialogStore.ts';

const setup = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const store = new FileGatewayUserDialogStore({directory: setup.directory});
const channel = new GatewayUserDialogChannel({sessionKey: setup.key.sessionId,
  projectKey: setup.key.projectRoot, bus: new GatewayUserDialogBus(), store, storeKey: setup.key,
  journal: new GatewayUserDialogJournal(setup.journalPath),
  emit(event) {
    fs.writeFileSync(path.join(setup.output, 'cold-owner-event.json'), JSON.stringify(event, null, 2));
  }});

// No abort or settlement: the pending Promise does not keep Node alive.
void channel.requestInput({toolCallId: 'cold-original-tool', toolName: 'request_user_input',
  prompt: 'Original process question', allowEmpty: false});
