// A patient's name as a link that opens their profile drawer. Use it in table cells.
import {Link} from '@astryxdesign/core/Link';
import {useStore} from '../store';
import {patientOf} from '../lib/util';

export function PatientLink({id, name}: {id: string; name?: string}) {
  const {S, openPatient} = useStore();
  return (
    <Link
      href="#"
      weight="medium"
      color="primary"
      onClick={e => {
        e.preventDefault();
        openPatient(id);
      }}>
      {name || patientOf(S, id).name}
    </Link>
  );
}
