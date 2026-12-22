---
"secretshare": patch
---

Reject incomplete link fragments before requesting a secret so a truncated key does not spend a view. Links without a fragment still prompt for a passphrase.
