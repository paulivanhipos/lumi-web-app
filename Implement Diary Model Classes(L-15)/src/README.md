# Model classes (task 2.02)

Plain JavaScript (CommonJS, Node 22+). No new dependencies. Run the tests with `npm test`.

```mermaid
classDiagram
class Owner { +id +name +vault +beneficiaries
  +addMemory() +getMemory() +listMemories() +updateMemory() +deleteMemory()
  +designateBeneficiary() +removeBeneficiary() +grantAccess() +revokeAccess() }
class Vault { +ownerId +size
  +addItem() +readAsOwner() +listForOwner() +updateItem() +removeItem()
  +readForBeneficiary() +listForBeneficiary() }
class Beneficiary { +id +name +relationship +protocol
  +assignProtocol() +permits() +readMemory() +listMemories() }
class Protocol { +id +name +status +grants
  +activate() +suspend() +addGrant() +revokeGrant() +permits() }
class Grant { +id +ownerId +scopeType +scopeValue +permission +isActive
  +revoke() +covers() }
Owner "1" *-- "1" Vault
Owner "1" o-- "0..*" Beneficiary
Beneficiary "1" o-- "0..1" Protocol
Protocol "1" *-- "0..*" Grant
```

## How it meets the criteria
- **Vault contents cannot be read from outside:** items are stored in a private field (`#items`) with no getter. Only methods can reach them, and they return copies.
- **Beneficiary holds a Protocol, Protocol holds Grants:** `Beneficiary.assignProtocol()` and `Protocol.addGrant()`.
- **Deny by default:** a beneficiary can read an item only if their Protocol is active and an active Grant from the same owner covers it. Missing and hidden items give the same `AccessDeniedError`.

## Assumptions / differences to note (update the Class Diagram if the team agrees)
- The Lumi bucket-list class diagram has no Owner, Vault, Protocol or Grant. These five classes follow the ALAALA proposal (Owner, vault, grants, deny by default).
- A Beneficiary holds **one** Protocol (the task says "a Protocol").
- Vault entries are plain objects `{id, title, content, classification, createdAt, updatedAt}`, not a separate class.
- A Grant covers one item (`scopeType: 'item'`) or a whole category (`'classification'`) and only has the `read` permission for now.
- This is a prototype model. Real enforcement must also happen on the server (NFR-01).
