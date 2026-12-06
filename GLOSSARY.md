# Vaulty

A personal, end-to-end encrypted vault for documents, images and videos. The cloud holds the only copy; the owner's devices sync with it.

## Vault and contents

**Vault**:
The owner's entire encrypted collection of **Items**, stored in the cloud.
_Avoid_: Drive, library, storage

**Owner**:
The single person a **Vault** belongs to.
_Avoid_: User, account, customer

**Item**:
One file in the **Vault**, together with its encrypted metadata (name, folder, tags).
_Avoid_: File (when the metadata is meant too), entry, asset

**Folder**:
A named container that places each **Item** in one spot in the **Vault**'s hierarchy.
_Avoid_: Directory, album

**Tag**:
A label the **Owner** attaches to **Items**. An **Item** can carry many **Tags**.
_Avoid_: Label, category

**Trash**:
Where removed **Items** wait for 30 days before they are deleted permanently. Items in Trash still count toward the **Quota**.
_Avoid_: Recycle bin, deleted items

**Quota**:
The storage ceiling for the **Vault**, set below the cloud's free allowance.
_Avoid_: Limit, capacity

**Pinned offline**:
An **Item** kept on a **Device** so it can be viewed without a connection.
_Avoid_: Downloaded, cached, synced

## Keys

**Master Key**:
The secret that unlocks all metadata in the **Vault**. It is held only by **Devices** and the **Recovery Key**.
_Avoid_: Password, vault key

**DEK**:
The per-**Item** key that encrypts one file's content. It is stored inside that **Item**'s encrypted metadata.
_Avoid_: File key, content key

**Recovery Key**:
A 24-word phrase that can restore the **Master Key** when no **Device** is left.
_Avoid_: Backup code, seed, password

**Transfer Key**:
A key bound to one **Device** that protects the **DEKs** of uploads still waiting in the queue, so those uploads can continue while the **Device** is in **Lock**.
_Avoid_: Queue key, upload key

**Rotation**:
Replacing the **Master Key** with a new one, which also issues a new **Recovery Key**.
_Avoid_: Rekey, reset

## Devices

**Device**:
An installation of the app that holds a wrapped copy of the **Master Key** and is registered with the **Vault**.
_Avoid_: Client, session, machine

**Pairing**:
Adding a new **Device** by letting an existing **Device** hand over the **Master Key** through a QR code.
_Avoid_: Login, linking, sign-in

**Revocation**:
Removing a **Device**'s access to the **Vault**.
_Avoid_: Logout, unlink, ban

**Lock**:
The state in which a **Device** has discarded the **Master Key** from memory and shows nothing until it is unlocked.
_Avoid_: Sign out, screen lock

## Movement of data

**Transfer**:
One background upload or download of an **Item** between a **Device** and the cloud.
_Avoid_: Job, task, sync

**Share-out**:
Handing a decrypted copy of an **Item** to another app or to the device's file system, at the **Owner**'s explicit request.
_Avoid_: Export (reserved for **Vault Export**), leak

**Vault Export**:
An encrypted, incremental copy of the whole **Vault** written outside the cloud, restorable with the **Recovery Key**.
_Avoid_: Backup, dump, sync

## Duplicates

**Exact Duplicate**:
Two **Items** whose file content is byte-for-byte identical, whatever their names.
_Avoid_: Copy, clone

**Near Duplicate**:
Two image **Items** that show the same picture after resizing, recompression, rotation, mirroring or loss of metadata.
_Avoid_: Similar image, lookalike

## Downloader (personal build only)

**Inbox**:
The queue of social-media links waiting for the desktop **Device** to fetch them into the **Vault**.
_Avoid_: Download queue, pending links

**Source Link**:
A social-media URL shared into the **Inbox**. It points to either a single post or a whole profile.
_Avoid_: URL, post link
