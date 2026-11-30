const sku = "BULK-EXPORT-ACTIVE";
const warehouse = "00000000-0000-4000-8000-000000000101";
const branch = "00000000-0000-4000-8000-000000000106";
const product = "e1000000-0000-4000-8000-000000000001";
const active = "e1000000-0000-4000-8000-000000000002";
const inactive = "e1000000-0000-4000-8000-000000000003";

function seedBulkVariantSql() {
  return `
    BEGIN;
    INSERT INTO catalog.products
      (id,nombre,descripcion,categoria_id,tipo_producto_id,marca_id,sku_base,slug,tiene_variantes,estado,catalog_version)
    VALUES ('${product}','Fixture Export Parent','Fixture local','test-category','test-type','test-brand',
      'BULK-EXPORT-PARENT','fixture-export-parent',true,'BORRADOR',0);
    INSERT INTO catalog.variants (id,product_id,sku,identifying_key,estado,catalog_version) VALUES
      ('${active}','${product}','${sku}','{"color":{"valor":"rojo"}}','BORRADOR',0),
      ('${inactive}','${product}','BULK-EXPORT-INACTIVE','{"color":{"valor":"azul"}}','INACTIVA',0);
    INSERT INTO catalog.variant_attribute_values (variant_id,caracteristica_id,nombre_snapshot,valor,es_identificador)
    VALUES ('${active}','color','Color','"rojo"',true), ('${inactive}','color','Color','"azul"',true);
    INSERT INTO catalog.product_images (product_id,url) VALUES ('${product}','https://example.test/product.png');
    INSERT INTO catalog.variant_images (variant_id,url)
      SELECT id, 'https://example.test/variant.png' FROM catalog.variants WHERE product_id='${product}';
    INSERT INTO catalog.sku_physical_profiles (sku_identity_id,peso_kg,largo_cm,ancho_cm,alto_cm)
      SELECT id,1,2,3,4 FROM catalog.sku_identity WHERE sku='${sku}';
    INSERT INTO catalog.activation_checks (product_id,variant_id,sku,dependency,operation_id,correlation_id,
        request_payload,state,result_payload,result_message_id)
    VALUES ('${product}',NULL,'BULK-EXPORT-PARENT','PRICING',gen_random_uuid(),gen_random_uuid(),
        '{"sku":"BULK-EXPORT-PARENT","dependencia":"PRICING"}','COMPLETED','{"ok":true}',gen_random_uuid()),
      ('${product}','${active}','${sku}','INVENTORY',gen_random_uuid(),gen_random_uuid(),
        jsonb_build_object('sku','${sku}','dependencia','INVENTORY'),'COMPLETED','{"ok":true}',gen_random_uuid());
    UPDATE catalog.variants SET estado='ACTIVA', catalog_version=1 WHERE id='${active}';
    UPDATE catalog.products SET estado='ACTIVO', catalog_version=1 WHERE id='${product}';
    INSERT INTO pricing.prices (product_id,price_version) VALUES ('${product}',3);
    INSERT INTO pricing.price_validities
      (price_id,precio_regular,precio_oferta,currency,valid_from,valid_until,price_version,motivo_cambio)
      SELECT id, d.regular, d.offer, 'PEN', d.start_at, d.end_at, d.version, 'Fixture exportación'
      FROM pricing.prices CROSS JOIN (
        VALUES (50,40,now()-interval '2 days',now()-interval '1 day',1),
               (25,19,now()-interval '1 day',now()+interval '1 day',2),
               (90,80,now()+interval '1 day',NULL,3)
      ) AS d(regular,offer,start_at,end_at,version) WHERE product_id='${product}';
    INSERT INTO inventory.locations (id,code,name,type,active)
      VALUES ('${branch}','BULK-EXPORT-STORE','Tienda de prueba','TIENDA',true);
    INSERT INTO inventory.stock_balance (sku_id,location_id,on_hand,reserved,blocked,stock_version)
      VALUES ('${sku}','${warehouse}',10,2,1,1), ('${sku}','${branch}',5,1,0,1);
    COMMIT;
  `;
}

function seedBulkSimpleSql(from, to) {
  return `
    BEGIN;
    INSERT INTO catalog.products
      (nombre,descripcion,categoria_id,tipo_producto_id,marca_id,sku_base,slug,tiene_variantes,estado,catalog_version)
    SELECT 'Fixture Export '||i,'Fixture local','test-category','test-type','test-brand',
      'BULK-EXPORT-SIMPLE-'||i,'fixture-export-simple-'||i,false,'BORRADOR',0
    FROM generate_series(${from},${to}) AS i;
    INSERT INTO catalog.product_images (product_id,url)
      SELECT id,'https://example.test/product.png' FROM catalog.products
        WHERE slug LIKE 'fixture-export-simple-%' AND estado='BORRADOR';
    INSERT INTO catalog.sku_physical_profiles (sku_identity_id,peso_kg,largo_cm,ancho_cm,alto_cm)
      SELECT s.id,1,2,3,4 FROM catalog.sku_identity s JOIN catalog.products p ON p.id=s.product_id
        WHERE p.slug LIKE 'fixture-export-simple-%' AND p.estado='BORRADOR';
    INSERT INTO catalog.activation_checks (product_id,sku,dependency,operation_id,correlation_id,
        request_payload,state,result_payload,result_message_id)
      SELECT id,sku_base, dependency,gen_random_uuid(),gen_random_uuid(),
        jsonb_build_object('sku',sku_base,'dependencia',dependency),'COMPLETED','{"ok":true}',gen_random_uuid()
      FROM catalog.products CROSS JOIN (VALUES ('PRICING'),('INVENTORY')) AS checks(dependency)
        WHERE slug LIKE 'fixture-export-simple-%' AND estado='BORRADOR';
    UPDATE catalog.products SET estado='ACTIVO', catalog_version=1
        WHERE slug LIKE 'fixture-export-simple-%' AND estado='BORRADOR';
    COMMIT;
  `;
}

export function bulkExportFixtureSql(count) {
  if (count === 1) return seedBulkVariantSql();
  if (count === 101) return seedBulkSimpleSql(1, 100);
  if (count === 500) return seedBulkSimpleSql(101, 499);
  return null;
}
