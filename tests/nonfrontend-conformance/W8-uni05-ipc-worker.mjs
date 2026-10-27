import { createRuntimeCoordination } from '../../ui/server/services/runtimeCoordination.js';

let state = 'missing';
const coordination = createRuntimeCoordination({ env: { PILOTDECK_RUNTIME_SUPERVISED: '1' },
  readConfigurationState: () => ({ state }) });
process.on('message', message => {
  if (message.command === 'configuration') { state = message.state; coordination.publishConfigurationState(); }
  if (message.command === 'retry') coordination.requestGatewayRetry();
  if (message.command === 'close') { coordination.dispose(); process.disconnect(); }
});
process.send({ fixture: 'ready' });
