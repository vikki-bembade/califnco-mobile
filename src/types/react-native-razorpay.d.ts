declare module "react-native-razorpay" {
  export type RazorpayCheckoutOptions = {
    key: string;
    order_id: string;
    amount: string;
    currency: "INR";
    name: string;
    description?: string;
    prefill?: {
      name?: string;
      email?: string;
      contact?: string;
    };
    theme?: { color?: string };
  };

  export type RazorpayCheckoutResult = {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  };

  const RazorpayCheckout: {
    open(options: RazorpayCheckoutOptions): Promise<RazorpayCheckoutResult>;
  };

  export default RazorpayCheckout;
}
