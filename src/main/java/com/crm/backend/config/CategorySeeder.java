package com.crm.backend.config;

import com.crm.backend.entity.Category;
import com.crm.backend.entity.ShopType;
import com.crm.backend.repository.CategoryRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;

@Component
@RequiredArgsConstructor
public class CategorySeeder implements CommandLineRunner {

    private final CategoryRepository categoryRepository;

    @Override
    public void run(String... args) {
        if (categoryRepository.count() > 0) return;

        seed(ShopType.FERTILIZER, Map.of(
                "Seeds", List.of("Paddy", "Wheat", "Maize", "Vegetables"),
                "Fertilizers", List.of("Urea", "DAP", "MOP", "NPK"),
                "Insecticides", List.of("Liquid", "Powder", "Granules"),
                "Tools", List.of("Sprayers", "Hand Tools")
        ));

        seed(ShopType.GROCERY, Map.of(
                "Grains & Pulses", List.of("Rice", "Wheat & Atta", "Dal & Pulses"),
                "Cooking Essentials", List.of("Edible Oils", "Spices & Masala", "Salt & Sugar"),
                "Beverages & Snacks", List.of("Tea & Coffee", "Biscuits", "Namkeen"),
                "Personal & Home Care", List.of("Soaps & Shampoos", "Detergents")
        ));

        seed(ShopType.PHARMACY, Map.of(
                "Medicines", List.of("Tablets & Capsules", "Syrups", "Injections"),
                "First Aid", List.of("Bandages & Gauze", "Antiseptics"),
                "Wellness", List.of("Vitamins & Supplements", "Baby Care")
        ));

        seed(ShopType.ELECTRONICS, Map.of(
                "Mobile & Accessories", List.of("Chargers & Cables", "Earphones", "Screen Guards"),
                "Home Appliances", List.of("Fans", "Mixer Grinders", "Irons"),
                "Lighting", List.of("LED Bulbs", "Tube Lights")
        ));

        seed(ShopType.HARDWARE, Map.of(
                "Tools", List.of("Hand Tools", "Power Tools"),
                "Plumbing", List.of("Pipes & Fittings", "Taps & Valves"),
                "Paints & Adhesives", List.of("Wall Paints", "Primers", "Adhesives")
        ));
    }

    private void seed(ShopType shopType, Map<String, List<String>> tree) {
        tree.forEach((parentName, children) -> {
            Category parent = categoryRepository.save(Category.builder()
                    .name(parentName)
                    .shopType(shopType)
                    .build());
            for (String childName : children) {
                categoryRepository.save(Category.builder()
                        .name(childName)
                        .parent(parent)
                        .shopType(shopType)
                        .build());
            }
        });
    }
}
