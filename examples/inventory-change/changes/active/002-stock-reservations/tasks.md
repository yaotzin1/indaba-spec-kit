# Tasks

- [ ] **T-01** (`service: inventory`, `ac: [AC-01]`, `touches: ["src/domain/errors.mjs"]`): Add the two new error classes.
- [ ] **T-02** (`service: inventory`, `ac: [AC-02]`, `touches: ["src/domain/reservation.mjs"]`, `reads: ["src/domain/errors.mjs", "src/domain/item.mjs"]`): Implement the reservation module.
- [ ] **T-03** (`service: inventory`, `ac: [AC-03]`, `touches: ["src/infra/memory-repository.mjs"]`): Add reservation storage.
- [ ] **T-04** (`service: inventory`, `ac: [AC-04]`, `touches: ["src/application/reserve-stock.mjs"]`, `reads: ["src/domain/errors.mjs", "src/domain/item.mjs", "src/domain/reservation.mjs", "src/infra/memory-repository.mjs", "src/infra/audit-log.mjs"]`): Implement reserving and releasing stock.
- [ ] **T-05** (`service: inventory`, `ac: [AC-05]`, `touches: ["src/application/read-items.mjs"]`, `reads: ["src/domain/reservation.mjs", "src/infra/memory-repository.mjs"]`): Add the availability query.
- [ ] **T-06** (`service: inventory`, `ac: [AC-06]`, `touches: ["src/application/update-item.mjs"]`, `reads: ["src/domain/errors.mjs", "src/domain/reservation.mjs", "src/infra/memory-repository.mjs"]`): Protect reserved stock on update.
- [ ] **T-07** (`service: inventory`, `ac: [AC-07]`, `touches: ["src/application/delete-item.mjs"]`, `reads: ["src/domain/errors.mjs", "src/domain/reservation.mjs", "src/infra/memory-repository.mjs"]`): Protect reserved stock on delete.
- [ ] **T-08** (`service: inventory`, `ac: [AC-08]`, `touches: ["src/application/handle.mjs"]`, `reads: ["src/application/reserve-stock.mjs", "src/application/read-items.mjs", "src/domain/errors.mjs"]`): Route the new actions.
