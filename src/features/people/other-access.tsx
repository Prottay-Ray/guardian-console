import { useQuery } from '@tanstack/react-query';
import { ACCESS_LABELS } from '@/api/access';
import type { MemberTarget } from '@/api/endpoints';
import type { AccessSource, PersonAccess } from '@/api/types';
import { QueryPanel } from '@/components/query-panel';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { textFor } from '@/lib/known';
import { accessQuery } from './queries';
import { PersonName } from './person-name';

const SOURCES: Record<AccessSource, string> = {
  ADMINISTRATOR: 'Administrator of Guardian',
  PROJECT: 'Added to the project',
  FLOW: 'Added to this flow',
};

/** Those whose access comes from somewhere else, so that a manager sees everyone who has any. */
export function OtherAccess({ target }: { target: MemberTarget }) {
  const access = useQuery(accessQuery(target));
  const here: AccessSource = 'projectId' in target ? 'PROJECT' : 'FLOW';
  const grantsElsewhere = (person: PersonAccess) =>
    person.grants.filter((grant) => grant.source !== here);
  return (
    <section aria-labelledby="other-access" className="flex flex-col gap-3">
      <div>
        <h2 id="other-access" className="text-base">
          Also have access
        </h2>
        <p className="text-muted">
          {here === 'FLOW'
            ? 'Through the project, or as an administrator. If someone has more than one access, the highest counts.'
            : 'Administrators have access to every project.'}
        </p>
      </div>
      <QueryPanel query={access}>
        {(people) => (
          <Table
            label="Also have access"
            head={
              <>
                <Th>Name</Th>
                <Th>Access</Th>
                <Th>Because</Th>
              </>
            }
          >
            {people
              .filter((person) => grantsElsewhere(person).length > 0)
              .map((person) => (
                <Tr key={person.userId}>
                  <Td>
                    <PersonName person={person} />
                  </Td>
                  <Td label="Access">{textFor(ACCESS_LABELS, person.accessLevel)}</Td>
                  <Td label="Because">
                    <ul>
                      {grantsElsewhere(person).map(({ source, accessLevel }) => (
                        <li key={source}>
                          {textFor(SOURCES, source)}
                          {source !== 'ADMINISTRATOR' &&
                            ` as ${textFor(ACCESS_LABELS, accessLevel)}`}
                        </li>
                      ))}
                    </ul>
                  </Td>
                </Tr>
              ))}
          </Table>
        )}
      </QueryPanel>
    </section>
  );
}
