import styles from "./keys.module.css";

export interface ScopeVault {
  id: string;
  name: string;
}

export function VaultScope({ vaults, selected = [] }: { vaults: ScopeVault[]; selected?: string[] }) {
  return <fieldset className={styles.scope}>
    <legend>Vault access</legend>
    {vaults.map(({ id, name }) => <label key={id}>
      <input type="checkbox" name="vault" value={id} defaultChecked={selected.includes(id)} /> {name}
    </label>)}
  </fieldset>;
}
