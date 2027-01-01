/** The wax seal of the Red Book, put to a protected species wherever its name stands. */

import { warning, type RedEntry } from '../red';

export const Seal = ({ entry }: { entry: RedEntry }) => (
  <b className="seal" title={warning(entry)}>
    {entry.cat}
  </b>
);
