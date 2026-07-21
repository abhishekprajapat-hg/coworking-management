import { SignatureStatus } from "@the-office-on-rent/shared";

export type SignatureRequest = {
  agreementId: string;
  signerName: string;
  signerEmail: string;
};

export type SignatureResult = {
  providerReference: string;
  status: SignatureStatus;
};

export interface SignatureProvider {
  sendForSignature(input: SignatureRequest): Promise<SignatureResult>;
  markManuallySigned(agreementId: string): Promise<SignatureResult>;
}

export class ManualSignatureProvider implements SignatureProvider {
  async sendForSignature(input: SignatureRequest): Promise<SignatureResult> {
    return {
      providerReference: `manual:${input.agreementId}`,
      status: SignatureStatus.Sent,
    };
  }

  async markManuallySigned(agreementId: string): Promise<SignatureResult> {
    return {
      providerReference: `manual:${agreementId}`,
      status: SignatureStatus.Signed,
    };
  }
}
