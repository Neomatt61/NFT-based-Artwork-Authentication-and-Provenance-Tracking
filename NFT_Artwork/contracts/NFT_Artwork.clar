;; NFT-based Artwork Authentication and Provenance Tracking
;; This contract manages authenticated artworks as NFTs with full provenance tracking

;; Constants
(define-constant contract-owner tx-sender)
(define-constant err-owner-only (err u100))
(define-constant err-not-token-owner (err u101))
(define-constant err-token-exists (err u102))
(define-constant err-token-not-found (err u103))
(define-constant err-not-authorized (err u104))
(define-constant err-invalid-artist (err u105))
(define-constant err-listing-not-found (err u106))
(define-constant err-insufficient-payment (err u107))
(define-constant err-self-transfer (err u108))

;; Data Variables
(define-data-var last-token-id uint u0)
(define-data-var provenance-event-id uint u0)

;; NFT Definition
(define-non-fungible-token artwork-nft uint)

;; Data Maps

;; Core artwork metadata
(define-map artworks
    { token-id: uint }
    {
        title: (string-ascii 100),
        artist: principal,
        creation-year: uint,
        medium: (string-ascii 50),
        dimensions: (string-ascii 50),
        edition-number: uint,
        total-editions: uint,
        ipfs-hash: (string-ascii 100),
        certification-date: uint,
        is-authentic: bool
    }
)

;; Verified artists registry
(define-map verified-artists
    { artist: principal }
    {
        name: (string-ascii 100),
        verified: bool,
        verification-date: uint,
        total-artworks: uint
    }
)

;; Provenance tracking - complete ownership history
(define-map provenance-records
    { event-id: uint }
    {
        token-id: uint,
        from: (optional principal),
        to: principal,
        transfer-date: uint,
        price: (optional uint),
        event-type: (string-ascii 20)
    }
)

;; Token to provenance events mapping
(define-map token-provenance-events
    { token-id: uint }
    { event-ids: (list 100 uint) }
)

;; Marketplace listings
(define-map marketplace-listings
    { token-id: uint }
    {
        seller: principal,
        price: uint,
        listed-date: uint,
        is-active: bool
    }
)

;; Artwork condition reports
(define-map condition-reports
    { token-id: uint, report-id: uint }
    {
        inspector: principal,
        condition: (string-ascii 20),
        notes: (string-ascii 500),
        inspection-date: uint
    }
)

(define-map token-report-count
    { token-id: uint }
    { count: uint }
)

;; Read-only functions

(define-read-only (get-last-token-id)
    (ok (var-get last-token-id))
)

(define-read-only (get-artwork-details (token-id uint))
    (ok (map-get? artworks { token-id: token-id }))
)

(define-read-only (get-owner (token-id uint))
    (ok (nft-get-owner? artwork-nft token-id))
)

(define-read-only (get-artist-info (artist principal))
    (ok (map-get? verified-artists { artist: artist }))
)

(define-read-only (is-verified-artist (artist principal))
    (match (map-get? verified-artists { artist: artist })
        artist-info (ok (get verified artist-info))
        (ok false)
    )
)

(define-read-only (get-provenance-record (event-id uint))
    (ok (map-get? provenance-records { event-id: event-id }))
)

(define-read-only (get-token-provenance-events (token-id uint))
    (ok (map-get? token-provenance-events { token-id: token-id }))
)

(define-read-only (get-listing (token-id uint))
    (ok (map-get? marketplace-listings { token-id: token-id }))
)

(define-read-only (get-condition-report (token-id uint) (report-id uint))
    (ok (map-get? condition-reports { token-id: token-id, report-id: report-id }))
)

;; Private functions

(define-private (add-provenance-event 
    (token-id uint)
    (from (optional principal))
    (to principal)
    (price (optional uint))
    (event-type (string-ascii 20)))
    (let
        (
            (new-event-id (+ (var-get provenance-event-id) u1))
            (current-events (default-to { event-ids: (list) } 
                (map-get? token-provenance-events { token-id: token-id })))
        )
        ;; Store provenance record
        (map-set provenance-records
            { event-id: new-event-id }
            {
                token-id: token-id,
                from: from,
                to: to,
                transfer-date: stacks-block-height,
                price: price,
                event-type: event-type
            }
        )
        
        ;; Update token's event list
        (map-set token-provenance-events
            { token-id: token-id }
            { event-ids: (unwrap-panic (as-max-len? 
                (append (get event-ids current-events) new-event-id) u100)) }
        )
        
        ;; Increment event ID
        (var-set provenance-event-id new-event-id)
        new-event-id
    )
)

;; Public functions

;; Register a verified artist
(define-public (register-artist (artist principal) (name (string-ascii 100)))
    (begin
        (asserts! (is-eq tx-sender contract-owner) err-owner-only)
        (ok (map-set verified-artists
            { artist: artist }
            {
                name: name,
                verified: true,
                verification-date: stacks-block-height,
                total-artworks: u0
            }
        ))
    )
)

;; Mint new authenticated artwork NFT
(define-public (mint-artwork
    (title (string-ascii 100))
    (creation-year uint)
    (medium (string-ascii 50))
    (dimensions (string-ascii 50))
    (edition-number uint)
    (total-editions uint)
    (ipfs-hash (string-ascii 100)))
    (let
        (
            (token-id (+ (var-get last-token-id) u1))
            (artist-info (unwrap! (map-get? verified-artists { artist: tx-sender }) 
                err-invalid-artist))
        )
        ;; Ensure artist is verified
        (asserts! (get verified artist-info) err-not-authorized)
        
        ;; Mint NFT
        (try! (nft-mint? artwork-nft token-id tx-sender))
        
        ;; Store artwork metadata
        (map-set artworks
            { token-id: token-id }
            {
                title: title,
                artist: tx-sender,
                creation-year: creation-year,
                medium: medium,
                dimensions: dimensions,
                edition-number: edition-number,
                total-editions: total-editions,
                ipfs-hash: ipfs-hash,
                certification-date: stacks-block-height,
                is-authentic: true
            }
        )
        
        ;; Update artist's artwork count
        (map-set verified-artists
            { artist: tx-sender }
            (merge artist-info { total-artworks: (+ (get total-artworks artist-info) u1) })
        )
        
        ;; Record initial provenance event (minting)
        (add-provenance-event token-id none tx-sender none "minted")
        
        ;; Update last token ID
        (var-set last-token-id token-id)
        (ok token-id)
    )
)

;; Transfer artwork with provenance tracking
(define-public (transfer-artwork (token-id uint) (recipient principal))
    (let
        (
            (owner (unwrap! (nft-get-owner? artwork-nft token-id) err-token-not-found))
        )
        ;; Verify sender is owner
        (asserts! (is-eq tx-sender owner) err-not-token-owner)
        (asserts! (not (is-eq tx-sender recipient)) err-self-transfer)
        
        ;; Transfer NFT
        (try! (nft-transfer? artwork-nft token-id tx-sender recipient))
        
        ;; Record provenance event
        (add-provenance-event token-id (some tx-sender) recipient none "transferred")
        
        (ok true)
    )
)

;; List artwork for sale
(define-public (list-artwork (token-id uint) (price uint))
    (let
        (
            (owner (unwrap! (nft-get-owner? artwork-nft token-id) err-token-not-found))
        )
        ;; Verify sender is owner
        (asserts! (is-eq tx-sender owner) err-not-token-owner)
        
        ;; Create listing
        (ok (map-set marketplace-listings
            { token-id: token-id }
            {
                seller: tx-sender,
                price: price,
                listed-date: stacks-block-height,
                is-active: true
            }
        ))
    )
)

;; Cancel listing
(define-public (cancel-listing (token-id uint))
    (let
        (
            (listing (unwrap! (map-get? marketplace-listings { token-id: token-id }) 
                err-listing-not-found))
        )
        ;; Verify sender is the seller
        (asserts! (is-eq tx-sender (get seller listing)) err-not-authorized)
        
        ;; Deactivate listing
        (ok (map-set marketplace-listings
            { token-id: token-id }
            (merge listing { is-active: false })
        ))
    )
)

;; Purchase listed artwork
(define-public (purchase-artwork (token-id uint))
    (let
        (
            (listing (unwrap! (map-get? marketplace-listings { token-id: token-id }) 
                err-listing-not-found))
            (owner (unwrap! (nft-get-owner? artwork-nft token-id) err-token-not-found))
        )
        ;; Verify listing is active
        (asserts! (get is-active listing) err-listing-not-found)
        (asserts! (not (is-eq tx-sender owner)) err-self-transfer)
        
        ;; Transfer payment to seller
        (try! (stx-transfer? (get price listing) tx-sender (get seller listing)))
        
        ;; Transfer NFT to buyer
        (try! (nft-transfer? artwork-nft token-id owner tx-sender))
        
        ;; Record sale in provenance
        (add-provenance-event token-id (some owner) tx-sender 
            (some (get price listing)) "sold")
        
        ;; Deactivate listing
        (map-set marketplace-listings
            { token-id: token-id }
            (merge listing { is-active: false })
        )
        
        (ok true)
    )
)

;; Add condition report
(define-public (add-condition-report
    (token-id uint)
    (condition (string-ascii 20))
    (notes (string-ascii 500)))
    (let
        (
            (artwork (unwrap! (map-get? artworks { token-id: token-id }) err-token-not-found))
            (report-count (default-to { count: u0 } 
                (map-get? token-report-count { token-id: token-id })))
            (new-report-id (+ (get count report-count) u1))
        )
        ;; Store condition report
        (map-set condition-reports
            { token-id: token-id, report-id: new-report-id }
            {
                inspector: tx-sender,
                condition: condition,
                notes: notes,
                inspection-date: stacks-block-height
            }
        )
        
        ;; Update report count
        (map-set token-report-count
            { token-id: token-id }
            { count: new-report-id }
        )
        
        (ok new-report-id)
    )
)

;; Revoke artist verification (admin only)
(define-public (revoke-artist (artist principal))
    (let
        (
            (artist-info (unwrap! (map-get? verified-artists { artist: artist }) 
                err-invalid-artist))
        )
        (asserts! (is-eq tx-sender contract-owner) err-owner-only)
        
        (ok (map-set verified-artists
            { artist: artist }
            (merge artist-info { verified: false })
        ))
    )
)

;; Get artwork authenticity status
(define-read-only (verify-authenticity (token-id uint))
    (match (map-get? artworks { token-id: token-id })
        artwork (ok (get is-authentic artwork))
        (ok false)
    )
)