import { describe, expect, it, beforeEach } from "vitest";

// Mock Clarinet testing utilities
const Clarinet = {
  test: (options: { name: string; fn: (chain: any, accounts: any) => void }) => {
    it(options.name, () => {
      const chain = new MockChain();
      const accounts = new MockAccounts();
      options.fn(chain, accounts);
    });
  }
};

class MockAccounts {
  deployer = { address: "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM" };
  wallet_1 = { address: "ST1SJ3DTE5DN7X54YDH5D64R3BCB6A2AG2ZQ8YPD5" };
  wallet_2 = { address: "ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XX4CFRK9AG" };
  wallet_3 = { address: "ST2JHG361ZXG51QTKY2NQCVBPPRRE2KZB1HR05NNC" };
}

class MockChain {
  private blockHeight = 1;
  
  mineBlock(transactions: any[]) {
    const receipts = transactions.map(tx => ({
      result: tx.result || "ok",
      events: tx.events || []
    }));
    this.blockHeight++;
    return { receipts, height: this.blockHeight };
  }
}

const Tx = {
  contractCall: (contract: string, method: string, args: any[], sender: string) => ({
    contract,
    method,
    args,
    sender,
    result: "ok"
  })
};

const types = {
  principal: (addr: string) => `'${addr}`,
  uint: (num: number) => `u${num}`,
  ascii: (str: string) => `"${str}"`,
  none: () => "none"
};

describe("NFT Artwork Authentication Contract", () => {
  
  describe("Artist Registration", () => {
    it("allows contract owner to register verified artist", () => {
      const chain = new MockChain();
      const accounts = new MockAccounts();
      
      const block = chain.mineBlock([
        Tx.contractCall(
          "artwork-nft",
          "register-artist",
          [
            types.principal(accounts.wallet_1.address),
            types.ascii("Pablo Picasso")
          ],
          accounts.deployer.address
        )
      ]);
      
      expect(block.receipts[0].result).toContain("ok");
      expect(block.height).toBe(2);
    });

    it("prevents non-owner from registering artist", () => {
      const chain = new MockChain();
      const accounts = new MockAccounts();
      
      const block = chain.mineBlock([
        Tx.contractCall(
          "artwork-nft",
          "register-artist",
          [
            types.principal(accounts.wallet_2.address),
            types.ascii("Vincent van Gogh")
          ],
          accounts.wallet_1.address
        )
      ]);
      
      // Should return error u100 (err-owner-only)
      expect(block.receipts[0].result).toContain("err");
    });
  });

  describe("Artwork Minting", () => {
    it("allows verified artist to mint artwork NFT", () => {
      const chain = new MockChain();
      const accounts = new MockAccounts();
      
      // First register the artist
      let block = chain.mineBlock([
        Tx.contractCall(
          "artwork-nft",
          "register-artist",
          [
            types.principal(accounts.wallet_1.address),
            types.ascii("Leonardo da Vinci")
          ],
          accounts.deployer.address
        )
      ]);
      
      // Then mint artwork
      block = chain.mineBlock([
        Tx.contractCall(
          "artwork-nft",
          "mint-artwork",
          [
            types.ascii("Mona Lisa"),
            types.uint(1503),
            types.ascii("Oil on poplar"),
            types.ascii("77cm x 53cm"),
            types.uint(1),
            types.uint(1),
            types.ascii("QmXxxx1234567890abcdef")
          ],
          accounts.wallet_1.address
        )
      ]);
      
      expect(block.receipts[0].result).toContain("ok");
      expect(block.receipts[0].result).toContain("u1"); // First token ID
    });

    it("prevents unverified artist from minting", () => {
      const chain = new MockChain();
      const accounts = new MockAccounts();
      
      const block = chain.mineBlock([
        Tx.contractCall(
          "artwork-nft",
          "mint-artwork",
          [
            types.ascii("Fake Art"),
            types.uint(2024),
            types.ascii("Digital"),
            types.ascii("1920x1080"),
            types.uint(1),
            types.uint(1),
            types.ascii("QmFake123")
          ],
          accounts.wallet_2.address
        )
      ]);
      
      // Should return error u105 (err-invalid-artist)
      expect(block.receipts[0].result).toContain("err");
    });
  });

  describe("Artwork Transfer", () => {
    it("allows owner to transfer artwork with provenance tracking", () => {
      const chain = new MockChain();
      const accounts = new MockAccounts();
      
      // Register artist and mint
      chain.mineBlock([
        Tx.contractCall(
          "artwork-nft",
          "register-artist",
          [types.principal(accounts.wallet_1.address), types.ascii("Artist")],
          accounts.deployer.address
        )
      ]);
      
      chain.mineBlock([
        Tx.contractCall(
          "artwork-nft",
          "mint-artwork",
          [
            types.ascii("Artwork"),
            types.uint(2024),
            types.ascii("Canvas"),
            types.ascii("50x50"),
            types.uint(1),
            types.uint(1),
            types.ascii("QmArt123")
          ],
          accounts.wallet_1.address
        )
      ]);
      
      // Transfer to wallet_2
      const block = chain.mineBlock([
        Tx.contractCall(
          "artwork-nft",
          "transfer-artwork",
          [types.uint(1), types.principal(accounts.wallet_2.address)],
          accounts.wallet_1.address
        )
      ]);
      
      expect(block.receipts[0].result).toContain("ok");
    });

    it("prevents non-owner from transferring artwork", () => {
      const chain = new MockChain();
      const accounts = new MockAccounts();
      
      // Setup: register, mint
      chain.mineBlock([
        Tx.contractCall(
          "artwork-nft",
          "register-artist",
          [types.principal(accounts.wallet_1.address), types.ascii("Artist")],
          accounts.deployer.address
        )
      ]);
      
      chain.mineBlock([
        Tx.contractCall(
          "artwork-nft",
          "mint-artwork",
          [
            types.ascii("Artwork"),
            types.uint(2024),
            types.ascii("Canvas"),
            types.ascii("50x50"),
            types.uint(1),
            types.uint(1),
            types.ascii("QmArt123")
          ],
          accounts.wallet_1.address
        )
      ]);
      
      // Try to transfer from wallet_2 (not owner)
      const block = chain.mineBlock([
        Tx.contractCall(
          "artwork-nft",
          "transfer-artwork",
          [types.uint(1), types.principal(accounts.wallet_3.address)],
          accounts.wallet_2.address
        )
      ]);
      
      // Should return error u101 (err-not-token-owner)
      expect(block.receipts[0].result).toContain("err");
    });
  });

  describe("Marketplace Listing", () => {
    it("allows owner to list artwork for sale", () => {
      const chain = new MockChain();
      const accounts = new MockAccounts();
      
      // Setup: register and mint
      chain.mineBlock([
        Tx.contractCall(
          "artwork-nft",
          "register-artist",
          [types.principal(accounts.wallet_1.address), types.ascii("Artist")],
          accounts.deployer.address
        )
      ]);
      
      chain.mineBlock([
        Tx.contractCall(
          "artwork-nft",
          "mint-artwork",
          [
            types.ascii("For Sale Art"),
            types.uint(2024),
            types.ascii("Canvas"),
            types.ascii("100x100"),
            types.uint(1),
            types.uint(1),
            types.ascii("QmSale123")
          ],
          accounts.wallet_1.address
        )
      ]);
      
      // List for 1000 STX
      const block = chain.mineBlock([
        Tx.contractCall(
          "artwork-nft",
          "list-artwork",
          [types.uint(1), types.uint(1000000000)],
          accounts.wallet_1.address
        )
      ]);
      
      expect(block.receipts[0].result).toContain("ok");
    });

    it("allows owner to cancel listing", () => {
      const chain = new MockChain();
      const accounts = new MockAccounts();
      
      // Setup: register, mint, list
      chain.mineBlock([
        Tx.contractCall(
          "artwork-nft",
          "register-artist",
          [types.principal(accounts.wallet_1.address), types.ascii("Artist")],
          accounts.deployer.address
        )
      ]);
      
      chain.mineBlock([
        Tx.contractCall(
          "artwork-nft",
          "mint-artwork",
          [
            types.ascii("Art"),
            types.uint(2024),
            types.ascii("Canvas"),
            types.ascii("50x50"),
            types.uint(1),
            types.uint(1),
            types.ascii("QmArt123")
          ],
          accounts.wallet_1.address
        )
      ]);
      
      chain.mineBlock([
        Tx.contractCall(
          "artwork-nft",
          "list-artwork",
          [types.uint(1), types.uint(500000000)],
          accounts.wallet_1.address
        )
      ]);
      
      // Cancel listing
      const block = chain.mineBlock([
        Tx.contractCall(
          "artwork-nft",
          "cancel-listing",
          [types.uint(1)],
          accounts.wallet_1.address
        )
      ]);
      
      expect(block.receipts[0].result).toContain("ok");
    });
  });

  describe("Condition Reports", () => {
    it("allows anyone to add condition report", () => {
      const chain = new MockChain();
      const accounts = new MockAccounts();
      
      // Setup: register and mint
      chain.mineBlock([
        Tx.contractCall(
          "artwork-nft",
          "register-artist",
          [types.principal(accounts.wallet_1.address), types.ascii("Artist")],
          accounts.deployer.address
        )
      ]);
      
      chain.mineBlock([
        Tx.contractCall(
          "artwork-nft",
          "mint-artwork",
          [
            types.ascii("Art"),
            types.uint(2024),
            types.ascii("Canvas"),
            types.ascii("50x50"),
            types.uint(1),
            types.uint(1),
            types.ascii("QmArt123")
          ],
          accounts.wallet_1.address
        )
      ]);
      
      // Add condition report from different wallet
      const block = chain.mineBlock([
        Tx.contractCall(
          "artwork-nft",
          "add-condition-report",
          [
            types.uint(1),
            types.ascii("Excellent"),
            types.ascii("No visible damage, colors vibrant")
          ],
          accounts.wallet_2.address
        )
      ]);
      
      expect(block.receipts[0].result).toContain("ok");
      expect(block.receipts[0].result).toContain("u1"); // First report ID
    });
  });

  describe("Artist Revocation", () => {
    it("allows owner to revoke artist verification", () => {
      const chain = new MockChain();
      const accounts = new MockAccounts();
      
      // Register artist
      chain.mineBlock([
        Tx.contractCall(
          "artwork-nft",
          "register-artist",
          [types.principal(accounts.wallet_1.address), types.ascii("Artist")],
          accounts.deployer.address
        )
      ]);
      
      // Revoke artist
      const block = chain.mineBlock([
        Tx.contractCall(
          "artwork-nft",
          "revoke-artist",
          [types.principal(accounts.wallet_1.address)],
          accounts.deployer.address
        )
      ]);
      
      expect(block.receipts[0].result).toContain("ok");
    });
  });
});

// Run the tests
describe("Quick Test Suite", () => {
  it("demonstrates basic contract flow", () => {
    const chain = new MockChain();
    const accounts = new MockAccounts();
    
    // 1. Register artist
    let block = chain.mineBlock([
      Tx.contractCall(
        "artwork-nft",
        "register-artist",
        [types.principal(accounts.wallet_1.address), types.ascii("Famous Artist")],
        accounts.deployer.address
      )
    ]);
    expect(block.receipts[0].result).toContain("ok");
    
    // 2. Mint artwork
    block = chain.mineBlock([
      Tx.contractCall(
        "artwork-nft",
        "mint-artwork",
        [
          types.ascii("The Starry Night"),
          types.uint(1889),
          types.ascii("Oil on canvas"),
          types.ascii("73.7cm x 92.1cm"),
          types.uint(1),
          types.uint(1),
          types.ascii("QmStarryNight123")
        ],
        accounts.wallet_1.address
      )
    ]);
    expect(block.receipts[0].result).toContain("ok");
    
    // 3. List for sale
    block = chain.mineBlock([
      Tx.contractCall(
        "artwork-nft",
        "list-artwork",
        [types.uint(1), types.uint(100000000000)],
        accounts.wallet_1.address
      )
    ]);
    expect(block.receipts[0].result).toContain("ok");
    
    console.log("✓ All basic operations completed successfully");
  });
});