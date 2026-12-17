
import React, {
  createContext,
  useContext,
  useState,
  useMemo,
  ReactNode,
} from "react";

export type DealerProduct = {
  id: string;
  name: string;
  dealerPrice: number;
  category: string;
  description?: string;
  stock: number;
  active?: boolean;
};

export type DealerCartItem = {
  product: DealerProduct;
  quantity: number;
};

type DealerCartContextType = {
  cartItems: DealerCartItem[];
  addToCart: (product: DealerProduct, quantity?: number) => void;
  increaseQuantity: (productId: string) => void;
  decreaseQuantity: (productId: string) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
  totalItems: number;
  subtotal: number;
};

const DealerCartContext = createContext<
  DealerCartContextType | undefined
>(undefined);

export function DealerCartProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [cartItems, setCartItems] = useState<DealerCartItem[]>([]);

  const addToCart = (
    product: DealerProduct,
    quantity: number = 1
  ) => {
    const validQuantity = Math.max(1, Math.floor(quantity));

    if (validQuantity > product.stock) {
      return;
    }

    setCartItems((previousItems) => {
      const existingItem = previousItems.find(
        (item) => item.product.id === product.id
      );

      if (existingItem) {
        const newQuantity = existingItem.quantity + validQuantity;

        if (newQuantity > product.stock) {
          return previousItems;
        }

        return previousItems.map((item) =>
          item.product.id === product.id
            ? { ...item, quantity: newQuantity, product }
            : item
        );
      }

      return [
        ...previousItems,
        { product, quantity: validQuantity },
      ];
    });
  };

  const increaseQuantity = (productId: string) => {
    setCartItems((previousItems) =>
      previousItems.map((item) => {
        if (item.product.id !== productId) {
          return item;
        }

        if (item.quantity >= item.product.stock) {
          return item;
        }

        return { ...item, quantity: item.quantity + 1 };
      })
    );
  };

  const decreaseQuantity = (productId: string) => {
    setCartItems((previousItems) =>
      previousItems
        .map((item) =>
          item.product.id === productId
            ? { ...item, quantity: item.quantity - 1 }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const removeFromCart = (productId: string) => {
    setCartItems((previousItems) =>
      previousItems.filter(
        (item) => item.product.id !== productId
      )
    );
  };

  const clearCart = () => {
    setCartItems([]);
  };

  const totalItems = useMemo(
    () =>
      cartItems.reduce(
        (total, item) => total + item.quantity,
        0
      ),
    [cartItems]
  );

  const subtotal = useMemo(
    () =>
      cartItems.reduce(
        (total, item) =>
          total + item.product.dealerPrice * item.quantity,
        0
      ),
    [cartItems]
  );

  return (
    <DealerCartContext.Provider
      value={{
        cartItems,
        addToCart,
        increaseQuantity,
        decreaseQuantity,
        removeFromCart,
        clearCart,
        totalItems,
        subtotal,
      }}
    >
      {children}
    </DealerCartContext.Provider>
  );
}

export function useDealerCart() {
  const context = useContext(DealerCartContext);

  if (!context) {
    throw new Error(
      "useDealerCart must be used inside DealerCartProvider"
    );
  }

  return context;
}
