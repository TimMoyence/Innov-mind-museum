import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { mockAdminDict } from '@/__tests__/helpers/admin-dict.fixture';
import { AdminHeader } from '@/components/admin/AdminHeader';
import { AdminList } from '@/components/admin/AdminList';
import { LoadState } from '@/components/admin/LoadState';
import { Badge } from '@/components/ui/Badge';
import { SelectField } from '@/components/ui/SelectField';
import { AdminDictProvider } from '@/lib/admin-dictionary';
import type { AdminListState } from '@/lib/hooks/useAdminList';

interface Row {
  id: number;
  name: string;
}

const listOf = (state: Partial<AdminListState<Row>>): AdminListState<Row> => ({
  rows: [],
  loading: false,
  error: null,
  page: 1,
  setPage: vi.fn(),
  totalPages: 1,
  total: 0,
  saving: false,
  refresh: vi.fn(),
  mutate: vi.fn(),
  ...state,
});

const renderList = (state: Partial<AdminListState<Row>>, tableLabel?: string) =>
  render(
    <AdminDictProvider dict={mockAdminDict} locale="en">
      <AdminList
        title="Œuvres"
        subtitle="Tout le catalogue"
        filters={null}
        list={listOf(state)}
        emptyLabel="Aucune œuvre"
        tableLabel={tableLabel}
        columns={[
          { header: 'Numéro', cell: (row) => row.id },
          { header: 'Nom', cell: (row) => <Badge className="vert">{row.name}</Badge> },
        ]}
      />
    </AdminDictProvider>,
  );

describe('AdminList', () => {
  it('range chaque valeur sous sa colonne', () => {
    renderList({ rows: [{ id: 7, name: 'Nymphéas' }] });
    const [header, row] = screen.getAllByRole('row');

    expect(within(header as HTMLElement).getAllByRole('columnheader')).toHaveLength(2);
    expect(
      within(row as HTMLElement)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    ).toEqual(['7', 'Nymphéas']);
  });

  it('une liste vide le dit sur toute la largeur', () => {
    renderList({});
    expect(screen.getByRole('cell', { name: 'Aucune œuvre' })).toHaveAttribute('colspan', '2');
  });

  it('un chargement cache la table, une erreur la laisse lisible', () => {
    const { unmount } = renderList({ loading: true });
    expect(screen.queryByRole('table')).toBeNull();
    unmount();

    renderList({ error: 'action impossible', rows: [{ id: 7, name: 'Nymphéas' }] });
    expect(screen.getByRole('alert')).toHaveTextContent('action impossible');
    expect(screen.getByRole('table')).toBeInTheDocument();
  });

  it('une table nommée se fait défiler au clavier', () => {
    renderList({}, 'Journal');
    expect(screen.getByRole('region', { name: 'Journal' })).toHaveAttribute('tabindex', '0');
  });

  it('la page suivante se demande à la liste', () => {
    const setPage = vi.fn();
    renderList({ page: 2, totalPages: 3, total: 45, setPage });
    fireEvent.click(screen.getByRole('button', { name: mockAdminDict.common.next }));
    expect(setPage).toHaveBeenCalledWith(3);
  });
});

describe('SelectField', () => {
  it('un filtre propose « tous », un choix ne le propose pas', () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <SelectField
        label="État"
        value=""
        options={['a', 'b']}
        labelOf={(option) => option.toUpperCase()}
        allLabel="Tous"
        onChange={onChange}
      />,
    );
    const options = () => screen.getAllByRole('option').map((option) => option.textContent);
    expect(options()).toEqual(['Tous', 'A', 'B']);
    fireEvent.change(screen.getByLabelText('État'), { target: { value: 'b' } });
    expect(onChange).toHaveBeenCalledWith('b');

    rerender(<SelectField label="État" value="a" options={['a', 'b']} onChange={onChange} />);
    expect(options()).toEqual(['a', 'b']);
  });
});

describe('AdminHeader et LoadState', () => {
  it('le titre est le seul de niveau 1, et rien ne s’affiche sans attente ni erreur', () => {
    render(<AdminHeader title="Avis" subtitle="Modération" />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Avis');

    const { container } = render(<LoadState loading={false} error={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});
