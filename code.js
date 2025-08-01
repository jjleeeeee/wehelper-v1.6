figma.showUI(__html__, { width: 300, height: 420 });

// === 상수 정의 및 유틸리티 ===
const cloudName = "dvoylr9r7";
const jsonUrl = "https://res.cloudinary.com/dvoylr9r7/raw/upload/weverseDummyData.json?v=" + Date.now();

// 이미지 캐싱 시스템
const imageCache = new Map();
// 데이터 캐싱 및 사전 로드
const dataCache = {
  dummyTexts: {},  // tag별로 그룹핑된 데이터
  thumbnails: {},
  products: null
};

// === 유틸리티 함수 ===
function getRandomNonDuplicate(list, usedSet) {
  const available = list.filter((_, idx) => !usedSet.has(idx));
  if (available.length === 0) return null;
  const randomIndex = Math.floor(Math.random() * available.length);
  const realIndex = list.findIndex(item => item === available[randomIndex]);
  usedSet.add(realIndex);
  return available[randomIndex];
}

// 데이터 그룹핑 유틸리티
function groupDataByTag(data) {
  // 이미 태그별로 그룹핑된 데이터이므로 그대로 반환
  return data;
}

async function getImageFromUrl(imageUrl) {
  if (imageCache.has(imageUrl)) {
    return imageCache.get(imageUrl);
  }
  
  try {
    const response = await fetch(imageUrl);
    const buffer = await response.arrayBuffer();
    const byteArray = new Uint8Array(buffer);
    const image = figma.createImage(byteArray);
    
    imageCache.set(imageUrl, image);
    return image;
  } catch (err) {
    console.error("이미지 로드 실패:", err);
    throw err;
  }
}

async function setImageFill(node, imageUrl) {
  try {
    const image = await getImageFromUrl(imageUrl);
    node.fills = [{
      type: "IMAGE",
      scaleMode: "FILL",
      imageHash: image.hash
    }];
    return true;
  } catch (err) {
    console.error("이미지 적용 실패:", err);
    return false;
  }
}

// 노드 검색 유틸리티
const nodeUtils = {
  findInstances(node, name) {
    if (node.type === "INSTANCE" && node.name === name) {
      return [node];
    } else if ("findAll" in node) {
      return node.findAll(n => n.type === "INSTANCE" && n.name === name);
    }
    return [];
  },
  
  findByTypeAndName(node, type, name) {
    if (node.type === type && node.name === name) {
      return [node];
    } else if ("findAll" in node) {
      return node.findAll(n => n.type === type && n.name === name);
    }
    return [];
  },
  
  async loadAndSetText(textNode, content) {
    if (!textNode || !content) return false;
    try {
      const fontToLoad = textNode.fontName === figma.mixed
        ? textNode.getRangeFontName(0, 1)
        : textNode.fontName;
      await figma.loadFontAsync(fontToLoad);
      textNode.characters = content;
      return true;
    } catch (err) {
      console.error("텍스트 설정 실패:", err);
      return false;
    }
  }
};

// 데이터 로드 유틸리티
const dataLoader = {
  async getDummyTexts() {
    if (Object.keys(dataCache.dummyTexts).length === 0) {
      try {
        const response = await fetch(jsonUrl);
        const data = await response.json();
        dataCache.dummyTexts = groupDataByTag(data);
      } catch (err) {
        console.error("더미 텍스트 로드 실패:", err);
        return null;
      }
    }
    return dataCache.dummyTexts;
  },
  
  async getThumbnailData(tag) {
    if (!dataCache.thumbnails[tag]) {
      try {
        const response = await fetch(`https://res.cloudinary.com/${cloudName}/image/list/${tag}.json`);
        dataCache.thumbnails[tag] = await response.json();
      } catch (err) {
        console.error(`${tag} 썸네일 데이터 로드 실패:`, err);
        return null;
      }
    }
    return dataCache.thumbnails[tag];
  },
  
  async getProductsData() {
    if (!dataCache.products) {
      try {
        const response = await fetch(`https://res.cloudinary.com/${cloudName}/image/list/enhypen_images.json`);
        dataCache.products = await response.json();
      } catch (err) {
        console.error("상품 데이터 로드 실패:", err);
        return null;
      }
    }
    return dataCache.products;
  }
};

// === 기능 구현 ===
async function setTextToParagraphs(selection, data) {
  if (!data || data.length === 0) return false;
  
  const usedIndexes = new Set();
  const successCount = { total: 0, success: 0 };

  for (const node of selection) {
    const paragraphs = nodeUtils.findByTypeAndName(node, "TEXT", "paragraph");
    successCount.total += paragraphs.length;

    for (const para of paragraphs) {
      const randomItem = getRandomNonDuplicate(data, usedIndexes);
      if (randomItem) {
        const success = await nodeUtils.loadAndSetText(para, randomItem);
        if (success) successCount.success++;
      }
    }
  }
  
  return successCount.success > 0;
}

async function applyDummyText(selection, tag) {
  try {
    const data = await dataLoader.getDummyTexts();
    console.log("실제 받아온 데이터:", data);
    console.log("요청 태그:", tag, "태그 데이터:", data ? data[tag] : undefined);
    if (!data) {
      figma.notify("❌ 더미 텍스트 데이터를 불러올 수 없습니다.");
      return;
    }

    const tagData = data[tag];
    if (!tagData || tagData.length === 0) {
      figma.notify(`❌ "${tag}" 태그 데이터가 없습니다.`);
      return;
    }

    const success = await setTextToParagraphs(selection, tagData);
    if (success) {
      figma.notify(`✅ "${tag}" 더미 텍스트 적용 완료!`);
    } else {
      figma.notify(`⚠️ "${tag}" 더미 텍스트 적용 실패`);
    }
  } catch (err) {
    console.error("❌ 더미 텍스트 오류:", err);
    figma.notify("❌ 더미 텍스트 가져오기 실패");
  }
}

async function applyDefaultProfile(selection) {
  try {
    const tag = "empty_profile";
    const publicId = "buafcgr1gft0atzefdun";
    const data = await dataLoader.getThumbnailData(tag);
    
    if (!data) {
      figma.notify("❌ 기본 프로필 데이터를 불러올 수 없습니다.");
      return;
    }
    
    const target = data.resources.find(item => item.public_id === publicId);
    if (!target) {
      figma.notify("❌ 기본 프로필 이미지를 찾을 수 없습니다.");
      return;
    }

    const imageUrl = `https://res.cloudinary.com/${cloudName}/image/upload/${target.public_id}.${target.format}`;
    let successCount = 0;

    for (const node of selection) {
      const instances = nodeUtils.findInstances(node, "Avatar");
      for (const instance of instances) {
        const imgLayer = instance.findOne(n => n.name === "avatarImage" && "fills" in n);
        if (imgLayer) {
          const success = await setImageFill(imgLayer, imageUrl);
          if (success) successCount++;
        }
      }
    }

    if (successCount > 0) {
      figma.notify(`✅ 기본 프로필 이미지 적용 완료! (${successCount}개)`);
    } else {
      figma.notify("⚠️ 적용할 이미지 레이어를 찾을 수 없습니다.");
    }
  } catch (err) {
    console.error("❌ 기본 프로필 오류:", err);
    figma.notify("❌ 기본 프로필 이미지 적용 실패");
  }
}

async function applyThumbnail(selection, tag) {
  if (!tag) {
    figma.notify("⚠️ 썸네일 옵션을 선택하세요.");
    return;
  }

  if (tag === "empty_profile") {
    await applyDefaultProfile(selection);
    return;
  }

  try {
    const data = await dataLoader.getThumbnailData(tag);
    if (!data || !data.resources) {
      figma.notify(`❌ "${tag}" 썸네일 데이터를 불러올 수 없습니다.`);
      return;
    }
    
    const resources = data.resources.filter(item => item.public_id && item.format);
    if (resources.length === 0) {
      figma.notify(`❌ "${tag}" 썸네일 이미지가 없습니다.`);
      return;
    }
    
    const allowDuplicateTags = [
      "artist_enhypen", "artist_seventeen", "artist_illit", "artist_lesserafim"
    ];
    const useDuplicate = allowDuplicateTags.includes(tag);
    const usedIds = new Set();
    let successCount = 0;

    for (const node of selection) {
      const instances = nodeUtils.findInstances(node, "Avatar");
      for (const instance of instances) {
        let random = useDuplicate
          ? resources[Math.floor(Math.random() * resources.length)]
          : getRandomNonDuplicate(resources, usedIds);

        if (!random) continue;

        const imageUrl = `https://res.cloudinary.com/${cloudName}/image/upload/${random.public_id}.${random.format}`;
        const imageLayers = instance.findAll(n => n.name === "avatarImage" && "fills" in n);
        
        for (const layer of imageLayers) {
          const success = await setImageFill(layer, imageUrl);
          if (success) successCount++;
        }

        // 타이틀 레이어 검색 로직 최적화
        let titleLayers = instance.findAll(n => n.type === "TEXT" && n.name === "avatarTitle");
        if (titleLayers.length === 0 && instance.parent) {
          titleLayers = instance.parent.findAll(n => n.type === "TEXT" && n.name === "avatarTitle");
        }
        
        let customTitle = null;
        if (random.context && random.context.custom) {
          customTitle = random.context.custom.title;
        }
        
        if (titleLayers.length > 0 && customTitle) {
          const success = await nodeUtils.loadAndSetText(titleLayers[0], customTitle);
          if (success) successCount++;
        }
      }
    }

    if (successCount > 0) {
      figma.notify(`✅ 썸네일 이미지 적용 완료! (${successCount}개)`);
    } else {
      figma.notify("⚠️ 적용할 이미지가 없습니다.");
    }
  } catch (err) {
    console.error("❌ 썸네일 이미지 오류:", err);
    figma.notify("❌ 썸네일 이미지 적용 실패");
  }
}

async function applyProducts(selection) {
  try {
    const data = await dataLoader.getProductsData();
    if (!data || !data.resources) {
      figma.notify("❌ 상품 데이터를 불러올 수 없습니다.");
      return;
    }
    
    const resources = data.resources.filter(item => item.public_id && item.format);
    if (resources.length === 0) {
      figma.notify("❌ 상품 이미지가 없습니다.");
      return;
    }
    
    const usedIds = new Set();
    let successCount = 0;

    for (const node of selection) {
      // 1. 인스턴스 처리 (기존 기능)
      const instances = nodeUtils.findInstances(node, "Product_Item");
      for (const instance of instances) {
        const random = getRandomNonDuplicate(resources, usedIds);
        if (!random) continue;

        const imageUrl = `https://res.cloudinary.com/${cloudName}/image/upload/${random.public_id}.${random.format}`;
        const imageLayers = instance.findAll(n => n.name === "productImage" && "fills" in n);
        
        for (const layer of imageLayers) {
          const success = await setImageFill(layer, imageUrl);
          if (success) successCount++;
        }

        // 가격 정보 업데이트 - 옵셔널 체이닝 수정
        let customData = null;
        if (random.context && random.context.custom) {
          customData = random.context.custom;
        }
        
        if (customData) {
          const salePrice = instance.findOne(n => n.type === "TEXT" && n.name === "salePrice");
          const discountPercent = instance.findOne(n => n.type === "TEXT" && n.name === "discountPercent");
          const regularPrice = instance.findOne(n => n.type === "TEXT" && n.name === "regularPrice");
          const productTitle = instance.findOne(n => n.type === "TEXT" && n.name === "productTitle");
          
          if (salePrice && customData.dc_price) {
            await nodeUtils.loadAndSetText(salePrice, customData.dc_price);
          }
          
          if (discountPercent && customData.dc_rate) {
            await nodeUtils.loadAndSetText(discountPercent, customData.dc_rate);
          }
          
          if (regularPrice && customData.price) {
            await nodeUtils.loadAndSetText(regularPrice, customData.price);
          }
          
          if (productTitle && customData.title) {
            await nodeUtils.loadAndSetText(productTitle, customData.title);
          }
        }
      }
      
      // 2. 일반 노드 처리 (새로운 기능)
      // 인스턴스가 아니거나 Product_Item이 아닌 경우에만 실행
      if (instances.length === 0) {
        // 선택한 노드 자체가 productImage인 경우
        if (node.name === "productImage" && "fills" in node) {
          const random = getRandomNonDuplicate(resources, usedIds);
          if (!random) continue;
          
          const imageUrl = `https://res.cloudinary.com/${cloudName}/image/upload/${random.public_id}.${random.format}`;
          
          // 이미지 적용
          const success = await setImageFill(node, imageUrl);
          if (success) successCount++;
          
          // 부모 노드에서 텍스트 레이어 찾기
          let parentNode = node.parent;
          let customData = null;
          
          if (random.context && random.context.custom) {
            customData = random.context.custom;
          }
          
          if (customData && parentNode) {
            // 텍스트 레이어 찾기
            const findTextLayer = (parent, name) => {
              if (!parent || !("findOne" in parent)) return null;
              return parent.findOne(n => n.type === "TEXT" && n.name === name);
            };
            
            const salePrice = findTextLayer(parentNode, "salePrice");
            const discountPercent = findTextLayer(parentNode, "discountPercent");
            const regularPrice = findTextLayer(parentNode, "regularPrice");
            const productTitle = findTextLayer(parentNode, "productTitle");
            
            // 텍스트 업데이트
            if (salePrice && customData.dc_price) {
              await nodeUtils.loadAndSetText(salePrice, customData.dc_price);
            }
            
            if (discountPercent && customData.dc_rate) {
              await nodeUtils.loadAndSetText(discountPercent, customData.dc_rate);
            }
            
            if (regularPrice && customData.price) {
              await nodeUtils.loadAndSetText(regularPrice, customData.price);
            }
            
            if (productTitle && customData.title) {
              await nodeUtils.loadAndSetText(productTitle, customData.title);
            }
          }
        } 
        // 노드 내부에서 productImage 레이어 찾기
        else {
          // productImage 레이어 찾기
          const productImages = "findAll" in node 
            ? node.findAll(n => n.name === "productImage" && "fills" in n)
            : [];
          
          if (productImages.length > 0) {
            const random = getRandomNonDuplicate(resources, usedIds);
            if (!random) continue;
            
            const imageUrl = `https://res.cloudinary.com/${cloudName}/image/upload/${random.public_id}.${random.format}`;
            
            // 이미지 적용
            for (const layer of productImages) {
              const success = await setImageFill(layer, imageUrl);
              if (success) successCount++;
            }
            
            // 관련 텍스트 레이어 찾기 (부모 노드에서 탐색)
            let parentNode = node;
            let customData = null;
            
            if (random.context && random.context.custom) {
              customData = random.context.custom;
            }
            
            if (customData) {
              // 텍스트 레이어 찾기
              const findTextLayer = (parent, name) => {
                if (!parent || !("findOne" in parent)) return null;
                return parent.findOne(n => n.type === "TEXT" && n.name === name);
              };
              
              const salePrice = findTextLayer(parentNode, "salePrice");
              const discountPercent = findTextLayer(parentNode, "discountPercent");
              const regularPrice = findTextLayer(parentNode, "regularPrice");
              const productTitle = findTextLayer(parentNode, "productTitle");
              
              // 텍스트 업데이트
              if (salePrice && customData.dc_price) {
                await nodeUtils.loadAndSetText(salePrice, customData.dc_price);
              }
              
              if (discountPercent && customData.dc_rate) {
                await nodeUtils.loadAndSetText(discountPercent, customData.dc_rate);
              }
              
              if (regularPrice && customData.price) {
                await nodeUtils.loadAndSetText(regularPrice, customData.price);
              }
              
              if (productTitle && customData.title) {
                await nodeUtils.loadAndSetText(productTitle, customData.title);
              }
            }
          }
        }
      }
    }

    if (successCount > 0) {
      figma.notify(`✅ 상품 이미지 교체 완료! (${successCount}개)`);
    } else {
      figma.notify("⚠️ 적용할 상품 이미지가 없습니다.");
    }
  } catch (err) {
    console.error("❌ 상품 이미지 오류:", err);
    figma.notify("❌ 상품 이미지 교체 실패");
  }
}

// === 아이콘 관련 기능 ===
// 프레임 찾기 함수 최적화
function getFrames(frameNames) {
  const frameMap = {};
  const frameNodesPromise = frameNames.map(name => {
    return {
      name,
      node: figma.currentPage.findOne(node => node.type === 'FRAME' && node.name === name)
    };
  });
  
  frameNodesPromise.forEach(({name, node}) => {
    frameMap[name] = node;
  });
  
  return frameMap;
}

function extractNamesFromFrames(frameMapping) {
  const names = {};
  for (const [key, frame] of Object.entries(frameMapping)) {
    names[key] = frame
      ? frame.children.map(child => ({ name: extractName(child.name), frame: key }))
      : [];
  }
  return names;
}

function extractName(nodeName) {
  const match = nodeName.match(/24\/em\/ic_(.+?)_(line|fill|special|medium|xsmall)/);
  return match ? match[1] : nodeName;
}

// 초기화 및 설정
const frames = getFrames([
  'iconPages_24', 
  'newIconPages_24', 
  'specialIconPages_24', 
  'newSpecialIconPages_24'
]);

const extractedNames = extractNamesFromFrames({
  icon24: frames.iconPages_24,
  newIcon24: frames.newIconPages_24,
  special24: frames.specialIconPages_24,
  newSpecial24: frames.newSpecialIconPages_24,
});

// UI 초기화 메시지 전송
figma.ui.postMessage({
  type: 'update-names',
  names: {
    iconPages_24: [
      ...extractedNames.icon24.map(item => item.name),
      ...extractedNames.newIcon24.map(item => item.name)
    ],
    specialIconPages_24: [
      ...extractedNames.special24.map(item => item.name),
      ...extractedNames.newSpecial24.map(item => item.name)
    ],
  },
});

function updateUIState() {
  const isFrameSelected = figma.currentPage.selection.some(node => node.type === 'FRAME');
  figma.ui.postMessage({ type: 'update-ui', isFrameSelected });
}

// 선택 상태 업데이트 및 이벤트 리스너 설정
updateUIState();
figma.on('selectionchange', updateUIState);

// === 메시지 핸들러 최적화 ===
figma.ui.onmessage = async (msg) => {
  const selection = figma.currentPage.selection;

  // 선택 검증 유틸리티
  const validateSelection = (type) => {
    if (selection.length === 0) {
      figma.notify(`⚠️ ${type}에 적용할 요소를 선택하세요.`);
      return false;
    }
    return true;
  };

  switch (msg.type) {
    case 'resize':
      figma.ui.resize(msg.width, msg.height);
      break;
      
    case 'apply-dummy-text':
      if (!validateSelection("더미 텍스트")) return;
      await applyDummyText(selection, msg.tag);
      break;

    case 'apply-thumbnail-random':
      if (!validateSelection("썸네일 이미지")) return;
      await applyThumbnail(selection, msg.tag);
      break;

    case 'apply-products':
      if (!validateSelection("상품 이미지")) return;
      await applyProducts(selection);
      break;

    case 'check-duplicate':
      const style = msg.style;
      let targetNames = [];
      
      if (style === 'special') {
        targetNames = [
          ...extractedNames.special24,
          ...extractedNames.newSpecial24
        ];
      } else {
        targetNames = [
          ...extractedNames.icon24,
          ...extractedNames.newIcon24
        ];
      }
      
      const duplicate = targetNames.find(item => item.name === msg.name);
      figma.ui.postMessage({
        type: 'check-result',
        isDuplicate: !!duplicate,
        frameName: duplicate ? duplicate.frame : null,
        elementName: duplicate ? duplicate.name : null,
      });
      break;

    case 'create-frames':
      const styleType = msg.style;
      const name = msg.name;
      const targetFrames = styleType === 'special'
        ? { frame24: frames.newSpecialIconPages_24 }
        : { frame24: frames.newIconPages_24 };

      const parentFrame = targetFrames.frame24;
      if (!parentFrame) {
        figma.notify("24 사이즈의 프레임을 찾을 수 없습니다.");
        return;
      }

      const selectedFrame = figma.currentPage.selection[0];
      if (!selectedFrame || selectedFrame.type !== 'FRAME') {
        figma.notify('생성할 프레임을 선택하세요.');
        return;
      }

      const newFrame = selectedFrame.clone();
      newFrame.resize(24, 24);
      const nameSuffix = styleType === 'line' ? '' : `_${styleType}`;
      newFrame.name = `24/em/ic_${name}${nameSuffix}_medium`;
      parentFrame.appendChild(newFrame);

      const component = figma.createComponent();
      component.name = newFrame.name;
      component.resize(newFrame.width, newFrame.height);

      while (newFrame.children.length) {
        component.appendChild(newFrame.children[0]);
      }

      parentFrame.appendChild(component);
      newFrame.remove();

      figma.notify("24 사이즈 아이콘 생성 완료!");
      break;
  }
};

// 사전 데이터 로드 - 플러그인 시작 시 실행
dataLoader.getDummyTexts();
dataLoader.getThumbnailData("empty_profile");
dataLoader.getProductsData();