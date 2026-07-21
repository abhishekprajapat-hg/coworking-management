export type PaymentProviderIntent = {
  amountPaise: number;
  currency: "INR";
  tenantCompanyId: string;
  invoiceId?: string;
};

export type PaymentProviderReceipt = {
  provider: string;
  providerPaymentId: string;
  status: "PENDING" | "PAID" | "FAILED";
};

export interface PaymentProviderAdapter {
  createPaymentIntent(input: PaymentProviderIntent): Promise<PaymentProviderReceipt>;
}

export class ManualPaymentProviderAdapter implements PaymentProviderAdapter {
  async createPaymentIntent(input: PaymentProviderIntent): Promise<PaymentProviderReceipt> {
    return {
      provider: "manual",
      providerPaymentId: `manual-${input.tenantCompanyId}-${Date.now()}`,
      status: "PENDING",
    };
  }
}
