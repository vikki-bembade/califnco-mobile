
import { StyleSheet } from "react-native";

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F4F8FC",
  },

  header: {
    paddingHorizontal: 20,
    paddingVertical: 18,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  brand: {
    fontSize: 23,
    fontWeight: "bold",
    color: "#0877C9",
    letterSpacing: 1.5,
  },

  headerSubtitle: {
    fontSize: 12,
    color: "#68778A",
    marginTop: 3,
  },

  cartButton: {
    backgroundColor: "#FFFFFF",
    width: 45,
    height: 45,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
  },

  cartIcon: {
    fontSize: 21,
  },

  searchContainer: {
    marginHorizontal: 20,
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 50,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 20,
  },

  searchIcon: {
    fontSize: 17,
    marginRight: 10,
  },

  searchInput: {
    flex: 1,
    fontSize: 14,
    color: "#172B4D",
  },

  banner: {
    marginHorizontal: 20,
    backgroundColor: "#0877C9",
    borderRadius: 18,
    padding: 22,
    marginBottom: 25,
  },

  bannerTitle: {
    color: "#FFFFFF",
    fontSize: 22,
    fontWeight: "bold",
  },

  bannerDescription: {
    color: "#E4F3FF",
    fontSize: 13,
    marginTop: 8,
    lineHeight: 20,
  },

  sectionTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#172B4D",
    marginHorizontal: 20,
    marginBottom: 14,
  },

  categoryScroll: {
    paddingLeft: 20,
    marginBottom: 25,
  },

  categoryButton: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 20,
    marginRight: 10,
  },

  selectedCategory: {
    backgroundColor: "#0877C9",
  },

  categoryText: {
    color: "#526174",
    fontSize: 13,
    fontWeight: "500",
  },

  selectedCategoryText: {
    color: "#FFFFFF",
  },

  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 15,
  },

  productCount: {
    color: "#68778A",
    fontSize: 12,
    marginRight: 20,
  },

  productList: {
    paddingHorizontal: 14,
    paddingBottom: 20,
  },

  productRow: {
    justifyContent: "space-between",
  },

  productCard: {
    width: "48%",
    backgroundColor: "#FFFFFF",
    borderRadius: 15,
    padding: 12,
    marginBottom: 14,
  },

  productImage: {
    width: "100%",
    height: 125,
    backgroundColor: "#F7FAFD",
    borderRadius: 10,
  },

  imagePlaceholder: {
    height: 125,
    backgroundColor: "#EAF1F8",
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 10,
  },

  placeholderText: {
    color: "#8492A6",
    fontSize: 12,
  },

  productName: {
    fontSize: 14,
    fontWeight: "bold",
    color: "#172B4D",
    marginTop: 12,
    minHeight: 36,
  },

  productCategory: {
    color: "#8290A3",
    fontSize: 11,
    marginTop: 5,
  },

  productPrice: {
    color: "#0877C9",
    fontSize: 17,
    fontWeight: "bold",
    marginTop: 8,
  },

  addButton: {
    backgroundColor: "#0877C9",
    paddingVertical: 10,
    borderRadius: 9,
    alignItems: "center",
    marginTop: 12,
  },

  addButtonText: {
    color: "#FFFFFF",
    fontWeight: "bold",
    fontSize: 12,
  },

  loader: {
    marginVertical: 40,
  },

  emptyText: {
    textAlign: "center",
    color: "#8290A3",
    marginVertical: 35,
  },

  bottomNavigation: {
    backgroundColor: "#FFFFFF",
    paddingVertical: 12,
    paddingHorizontal: 15,
    flexDirection: "row",
    justifyContent: "space-around",
    borderTopWidth: 1,
    borderTopColor: "#E9EEF4",
  },

  navText: {
    textAlign: "center",
    color: "#8793A3",
    fontSize: 11,
    lineHeight: 19,
  },

  activeNavText: {
    textAlign: "center",
    color: "#0877C9",
    fontSize: 11,
    fontWeight: "bold",
    lineHeight: 19,
  },
});

export default styles;
