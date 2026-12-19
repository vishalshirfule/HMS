// The staff side (served at /staff): the shared hospital store around the app frame.
import {StoreProvider} from './store';
import App from './App';

export default function StaffApp() {
  return (
    <StoreProvider>
      <App />
    </StoreProvider>
  );
}
