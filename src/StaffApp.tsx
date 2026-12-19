// The staff side (served at /staff): the shared hospital store around the app frame.
// Messages appear bottom-left, away from the row buttons on the right of every table, so a click aimed at a
// message that has just closed cannot land on a row action underneath it.
import {ToastViewport} from '@astryxdesign/core/Toast';
import {StoreProvider} from './store';
import App from './App';

export default function StaffApp() {
  return (
    <ToastViewport position="bottomStart" maxVisible={3}>
      <StoreProvider>
        <App />
      </StoreProvider>
    </ToastViewport>
  );
}
