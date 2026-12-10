import { useState } from 'react';
import '../style/Gallery.css';
import data from '../data.json'; 
import TravelMap from './TravelMap';
import Window from './Window';
import Modal from './Modal';

export default function Gallery() {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const { gallery } = data;

  const handleNext = () => {
    setCurrentIndex((currentIndex + 1) % gallery.length);
  };

  const handlePrev = () => {
    setCurrentIndex((currentIndex - 1 + gallery.length) % gallery.length);
  };

  const openModal = (index: number) => {
    setCurrentIndex(index);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
  };

  return (
    <Window title="Gallery">
    <div className="mx-4 mt-4">
    <section className="gallery-section mb-4">
      <p>Gallery of some photos I took - Click to expand!</p>
      <div className="gallery-grid">
        {gallery.map((item, index) => (
          <div
            key={index}
            className="thumbnail"
            onClick={() => openModal(index)}
          >
            
            {item.type === 'image' ? (
              <img src={item.src} alt={item.alt} />
            ) : (
              <video src={item.src} muted />
            )}
          </div>
        ))}
      </div>

      {isModalOpen && (
        <Modal label="Photo viewer" onClose={closeModal}>
        <div className="retro-modal">
          <div className="modal-header">
            <button onClick={closeModal} className="close-btn">X</button>
          </div>
          <div className="modal-content">
            {gallery[currentIndex].type === 'image' ? (
              <img
                src={gallery[currentIndex].src}
                alt={gallery[currentIndex].alt}
              />
            ) : (
              <video
                src={gallery[currentIndex].src}
                controls
                autoPlay
              />
            )}
          </div>
          <div className="modal-controls">
            <button onClick={handlePrev} className="arrow-btn">❮</button>
            <button onClick={handleNext} className="arrow-btn">❯</button>
          </div>
        </div>
        </Modal>
      )}
    </section>
    <TravelMap />
    </div>
    </Window>
  );
}
