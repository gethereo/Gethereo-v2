// Stock photos for sample content. Every id below was checked (HTTP 200) on images.unsplash.com when this file was written.
// Use photo(category, index) instead of writing image URLs by hand: a made-up photo id is a broken picture.

export type PhotoCategory =
  | 'cars'
  | 'food'
  | 'realestate'
  | 'people'
  | 'tech'
  | 'business'
  | 'fashion'
  | 'health'
  | 'travel'
  | 'fitness'
  | 'education'
  | 'finance'
  | 'music'
  | 'nature'
  | 'interior'
  | 'shoes'
  | 'culture'
  | 'pets'
  | 'logistics'
  | 'flowers'
  | 'jewelry'

const IDS: Record<PhotoCategory, readonly string[]> = {
  cars: ['photo-1494976388531-d1058494cdd8', 'photo-1503376780353-7e6692767b70', 'photo-1555215695-3004980ad54e', 'photo-1542362567-b07e54358753', 'photo-1583121274602-3e2820c69888', 'photo-1492144534655-ae79c964c9d7'],
  food: ['photo-1504674900247-0877df9cc836', 'photo-1565299624946-b28f40a0ae38', 'photo-1555396273-367ea4eb4db5', 'photo-1551782450-a2132b4ba21d', 'photo-1540189549336-e6e99c3679fe', 'photo-1414235077428-338989a2e8c0'],
  realestate: ['photo-1568605114967-8130f3a36994', 'photo-1600585154340-be6161a56a0c', 'photo-1560448204-e02f11c3d0e2', 'photo-1512917774080-9991f1c4c750', 'photo-1564013799919-ab600027ffc6', 'photo-1502672260266-1c1ef2d93688'],
  people: ['photo-1522202176988-66273c2fd55f', 'photo-1573496359142-b8d87734a5a2', 'photo-1507003211169-0a1dd7228f2d', 'photo-1494790108377-be9c29b29330', 'photo-1500648767791-00dcc994a43e', 'photo-1438761681033-6461ffad8d80'],
  tech: ['photo-1518770660439-4636190af475', 'photo-1519389950473-47ba0277781c', 'photo-1461749280684-dccba630e2f6', 'photo-1550751827-4bd374c3f58b', 'photo-1531297484001-80022131f5a1', 'photo-1488590528505-98d2b5aba04b'],
  business: ['photo-1551288049-bebda4e38f71', 'photo-1460925895917-afdab827c52f', 'photo-1454165804606-c3d57bc86b40', 'photo-1556742049-0cfed4f6a45d', 'photo-1553877522-43269d4ea984', 'photo-1542744173-8e7e53415bb0'],
  fashion: ['photo-1445205170230-053b83016050', 'photo-1441986300917-64674bd600d8', 'photo-1483985988355-763728e1935b', 'photo-1490481651871-ab68de25d43d', 'photo-1523381210434-271e8be1f52b', 'photo-1558769132-cb1aea458c5e'],
  health: ['photo-1576091160399-112ba8d25d1d', 'photo-1559757148-5c350d0d3c56', 'photo-1571019613454-1cb2f99b2d8b', 'photo-1505751172876-fa1923c5c528', 'photo-1584515933487-779824d29309', 'photo-1544367567-0f2fcb009e0b'],
  travel: ['photo-1476514525535-07fb3b4ae5f1', 'photo-1507525428034-b723cf961d3e', 'photo-1469854523086-cc02fe5d8800', 'photo-1488646953014-85cb44e25828', 'photo-1530789253388-582c481c54b0', 'photo-1436491865332-7a61a109cc05'],
  fitness: ['photo-1534438327276-14e5300c3a48', 'photo-1571902943202-507ec2618e8f', 'photo-1517836357463-d25dfeac3438', 'photo-1518611012118-696072aa579a'],
  education: ['photo-1503676260728-1c00da094a0b', 'photo-1427504494785-3a9ca7044f45', 'photo-1456513080510-7bf3a84b82f8'],
  finance: ['photo-1579621970563-ebec7560ff3e', 'photo-1611974789855-9c2a0a7236a3', 'photo-1590283603385-17ffb3a7f29f', 'photo-1559526324-4b87b5e36e44'],
  music: ['photo-1511671782779-c97d3d27a1d4', 'photo-1493225457124-a3eb161ffa5f', 'photo-1470225620780-dba8ba36b745'],
  nature: ['photo-1441974231531-c6227db76b6e', 'photo-1470071459604-3b5ec3a7fe05', 'photo-1501785888041-af3ef285b470'],
  interior: ['photo-1586023492125-27b2c045efd7', 'photo-1618221195710-dd6b41faaea6', 'photo-1555041469-a586c61ea9bc', 'photo-1493663284031-b7e3aefcae8e'],
  shoes: ['photo-1542291026-7eec264c27ff', 'photo-1549298916-b41d501d3772', 'photo-1460353581641-37baddab0fa2', 'photo-1595950653106-6c9ebd614d3a', 'photo-1600185365926-3a2ce3cdb9eb', 'photo-1608231387042-66d1773070a5', 'photo-1525966222134-fcfa99b8ae77', 'photo-1606107557195-0e29a4b5b4aa'],
  culture: ['photo-1641128324972-af3212f0f6bd', 'photo-1507608616759-54f48f0af0ee', 'photo-1524231757912-21f4fe3a7200', 'photo-1541432901042-2d8bd64b4a9b', 'photo-1527838832700-5059252407fa', 'photo-1589561454226-796a8aa89b05', 'photo-1467269204594-9661b134dd2b', 'photo-1513326738677-b964603b136d'],
  pets: ['photo-1628009368231-7bb7cfcb0def', 'photo-1587300003388-59208cc962cb', 'photo-1548199973-03cce0bbc87b', 'photo-1583511655857-d19b40a7a54e', 'photo-1514888286974-6c03e2ca1dba', 'photo-1450778869180-41d0601e046e', 'photo-1576201836106-db1758fd1c97', 'photo-1543466835-00a7907e9de1'],
  logistics: ['photo-1586528116311-ad8dd3c8310d', 'photo-1601584115197-04ecc0da31d7', 'photo-1553413077-190dd305871c', 'photo-1519003722824-194d4455a60c', 'photo-1580674285054-bed31e145f59', 'photo-1566576721346-d4a3b4eaeb55', 'photo-1578575437130-527eed3abbec', 'photo-1494412574643-ff11b0a5c1c3'],
  flowers: ['photo-1487530811176-3780de880c2d', 'photo-1561181286-d3fee7d55364', 'photo-1455659817273-f96807779a8a', 'photo-1526047932273-341f2a7631f9', 'photo-1468327768560-75b778cbb551', 'photo-1519378058457-4c29a0a2efac', 'photo-1563241527-3004b7be0ffd', 'photo-1490750967868-88aa4486c946'],
  jewelry: ['photo-1605100804763-247f67b3557e', 'photo-1611591437281-460bfbe1220a', 'photo-1599643478518-a784e5dc4c8f', 'photo-1573408301185-9146fe634ad0', 'photo-1601121141461-9d6647bca1ed', 'photo-1515562141207-7a88fb7ce338', 'photo-1535632066927-ab7c9ab60908', 'photo-1602173574767-37ac01994b2a'],
}

/** A ready-to-use image address. The index wraps around, so photo('cars', 7) is always valid. */
export function photo(category: PhotoCategory, index = 0, width = 800): string {
  const ids = IDS[category]
  const id = ids[((index % ids.length) + ids.length) % ids.length]
  return `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=70`
}
